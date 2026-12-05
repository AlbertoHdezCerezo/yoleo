import { RecordNotFoundError, StorageError, StorageFullError } from './errors.js'

/**
 * A plain object the browser can clone (no class instances, no functions; a
 * `Blob` is fine), with a non-empty `id` the caller makes.
 *
 * @typedef {{ id: string } & Object<string, unknown>} StorageRecord
 */

/** The name the browser gives the error it raises when it has no room left. */
const QUOTA_EXCEEDED = 'QuotaExceededError'

/**
 * One store of the vault: keeps plain records by their id. Every read and
 * write is one IndexedDB transaction, and a write resolves only once the
 * transaction has committed. This is the one place where records are read
 * and written, so encryption can be added here later without touching the
 * models.
 *
 * Get one from `Database#store`.
 *
 * @example
 * const downloads = database.store('downloads')
 * await downloads.put({ id: 'd1', status: 'queued' })
 * await downloads.update('d1', (download) => ({ ...download, status: 'running' }))
 */
export class Store {
  /** @type {IDBDatabase} */
  #connection
  /** @type {string} */
  #name

  /**
   * @param {object} options
   * @param {IDBDatabase} options.connection the open database
   * @param {string} options.name the store's name, declared by the database
   */
  constructor ({ connection, name }) {
    this.#connection = connection
    this.#name = name
  }

  /**
   * @param {string} id
   * @returns {Promise<StorageRecord | null>} the record, or `null` when there is none
   */
  async find (id) {
    const record = await this.#request('readonly', 'find', id, (store) => store.get(id))
    return record ?? null
  }

  /** @returns {Promise<StorageRecord[]>} every record, in id order */
  async all () {
    return this.#request('readonly', 'all', undefined, (store) => store.getAll())
  }

  /**
   * Adds the record, or replaces the one with the same id.
   *
   * @param {StorageRecord} record
   * @returns {Promise<StorageRecord>} the record
   */
  async put (record) {
    this.#validateRecordHasAnId(record)
    await this.#request('readwrite', 'put', record.id, (store) => store.put(record))
    return record
  }

  /**
   * Reads the record, changes it and writes it back in one transaction, so two
   * updates of the same record never lose each other's change.
   *
   * @param {string} id
   * @param {(record: StorageRecord) => StorageRecord} change returns the new
   *   record, with the same id. It is synchronous: the transaction closes at
   *   the first `await`.
   * @returns {Promise<StorageRecord>} the changed record
   * @throws {RecordNotFoundError} when there is no record with that id
   * @throws {StorageError} when `change` changes the id; nothing is written
   */
  async update (id, change) {
    const transaction = this.#begin('readwrite', 'update', id)
    const store = transaction.objectStore(this.#name)
    let changed
    let failure

    let reading
    try {
      reading = store.get(id)
    } catch (error) {
      throw this.#storageErrorFrom(error, 'update', id)
    }
    reading.onsuccess = () => {
      try {
        changed = this.#changedRecord(id, reading.result, change)
      } catch (error) {
        failure = error
        transaction.abort()
        return
      }
      try {
        store.put(changed)
      } catch (error) {
        failure = this.#storageErrorFrom(error, 'update', id)
        transaction.abort()
      }
    }

    try {
      await this.#completion(transaction)
    } catch (error) {
      throw failure ?? this.#storageErrorFrom(error, 'update', id)
    }
    return changed
  }

  /**
   * Deletes the record. Deleting a record that is not there is not an error.
   *
   * @param {string} id
   * @returns {Promise<void>}
   */
  async delete (id) {
    await this.#request('readwrite', 'delete', id, (store) => store.delete(id))
  }

  /**
   * Runs one request in its own transaction and resolves with its result once
   * the transaction has committed.
   *
   * @param {IDBTransactionMode} mode
   * @param {string} operation the public method, for error messages
   * @param {string | undefined} id the record's id, for error messages
   * @param {(store: IDBObjectStore) => IDBRequest} makeRequest
   * @returns {Promise<any>}
   */
  async #request (mode, operation, id, makeRequest) {
    const transaction = this.#begin(mode, operation, id)
    let request
    try {
      request = makeRequest(transaction.objectStore(this.#name))
    } catch (error) {
      throw this.#storageErrorFrom(error, operation, id)
    }
    try {
      await this.#completion(transaction)
    } catch (error) {
      throw this.#storageErrorFrom(error, operation, id)
    }
    return request.result
  }

  /**
   * @param {IDBTransactionMode} mode
   * @param {string} operation
   * @param {string | undefined} id
   * @returns {IDBTransaction}
   */
  #begin (mode, operation, id) {
    try {
      return this.#connection.transaction(this.#name, mode)
    } catch (error) {
      throw this.#storageErrorFrom(error, operation, id)
    }
  }

  /**
   * @param {IDBTransaction} transaction
   * @returns {Promise<void>} resolves when the transaction commits, rejects
   *   with the browser's error when it aborts
   */
  #completion (transaction) {
    return new Promise((resolve, reject) => {
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(transaction.error)
    })
  }

  /**
   * @param {string} id
   * @param {StorageRecord | undefined} record the record as read, if any
   * @param {(record: StorageRecord) => StorageRecord} change
   * @returns {StorageRecord}
   */
  #changedRecord (id, record, change) {
    if (record === undefined) {
      throw new RecordNotFoundError(`Could not update record "${id}" in store "${this.#name}": there is no such record`)
    }
    const changed = change(record)
    this.#validateIdIsUnchanged(id, changed)
    return changed
  }

  /**
   * @param {StorageRecord} record
   */
  #validateRecordHasAnId (record) {
    if (record.id == null || record.id === '') {
      throw new StorageError(`Could not put a record in store "${this.#name}": the record has no id`)
    }
  }

  /**
   * @param {string} id
   * @param {StorageRecord} changed
   */
  #validateIdIsUnchanged (id, changed) {
    if (changed.id !== id) {
      throw new StorageError(`Could not update record "${id}" in store "${this.#name}": the change must keep the record's id`)
    }
  }

  /**
   * Turns the browser's error into a vault error that names only its kind,
   * because the browser's own message can quote the record.
   *
   * @param {DOMException | null} error `null` when the transaction was
   *   aborted without one
   * @param {string} operation
   * @param {string | undefined} id
   * @returns {StorageError}
   */
  #storageErrorFrom (error, operation, id) {
    const what = id === undefined ? `the records of store "${this.#name}"` : `record "${id}" in store "${this.#name}"`
    const reason = error?.name ?? 'AbortError'
    const message = `Could not ${operation} ${what} (${reason})`
    return reason === QUOTA_EXCEEDED ? new StorageFullError(message) : new StorageError(message)
  }
}
