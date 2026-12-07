import { RecordNotFoundError } from '../storage/index.js'
import { PersistenceError } from './errors.js'

/**
 * A model's store in the vault: what a model asks of it (find a record,
 * read them all, insert one, update some attributes, delete one), in plain
 * records. BaseModel builds one for each call; models never touch IndexedDB.
 *
 * @example
 * const store = new ModelStore({ database, model: 'Download', name: 'downloads' })
 * await store.update('d1', { status: 'running' })
 */
export class ModelStore {
  /** @type {import('../storage/index.js').Database | Promise<import('../storage/index.js').Database> | null} */
  #database
  /** @type {string} */
  #model
  /** @type {string | null} */
  #name

  /**
   * @param {object} options
   * @param {import('../storage/index.js').Database | Promise<import('../storage/index.js').Database> | null} options.database
   *   the one `BaseModel.useDatabase` set, if any: a database, or one still opening
   * @param {string} options.model the model's name, for error messages
   * @param {string | null} options.name the store the model declared with `storedIn`, if any
   * @throws {PersistenceError} when no database is set, or the model declared no store
   */
  constructor ({ database, model, name }) {
    this.#database = database
    this.#model = model
    this.#name = name
    this.#validateDatabaseIsSet()
    this.#validateModelIsStored()
  }

  /**
   * @param {string} id
   * @returns {Promise<import('../storage/store.js').StorageRecord>}
   * @throws {RecordNotFoundError} when there is no record with that id
   */
  async find (id) {
    const store = await this.#store()
    const record = await store.find(id)
    if (record === null) {
      throw new RecordNotFoundError(`Could not find ${this.#model} "${id}" in store "${this.#name}": there is no such record`)
    }
    return record
  }

  /** @returns {Promise<import('../storage/store.js').StorageRecord[]>} every record of the store */
  async all () {
    const store = await this.#store()
    return store.all()
  }

  /**
   * @param {import('../storage/store.js').StorageRecord} record a record not stored yet, with its new id
   * @returns {Promise<void>}
   */
  async insert (record) {
    const store = await this.#store()
    await store.put(record)
  }

  /**
   * Writes only the given attributes over the stored record, in one
   * transaction, so a change someone else saved to another attribute stays.
   *
   * @param {string} id
   * @param {Record<string, unknown>} changes the attributes to write, by name
   * @returns {Promise<void>}
   * @throws {RecordNotFoundError} when there is no record with that id
   */
  async update (id, changes) {
    const store = await this.#store()
    await store.update(id, (record) => ({ ...record, ...changes }))
  }

  /**
   * @param {string} id
   * @returns {Promise<void>}
   */
  async delete (id) {
    const store = await this.#store()
    await store.delete(id)
  }

  /**
   * Waits for the database when it is still opening.
   *
   * @returns {Promise<import('../storage/index.js').Store>}
   * @throws {import('../storage/index.js').StorageError} when the database could not open
   */
  async #store () {
    const database = await this.#database
    return database.store(this.#name)
  }

  #validateDatabaseIsSet () {
    if (this.#database === null) {
      throw new PersistenceError(`${this.#model}: no database is set; call BaseModel.useDatabase(database) first`)
    }
  }

  #validateModelIsStored () {
    if (this.#name === null) {
      throw new PersistenceError(`${this.#model}: it is not stored; declare its store with this.storedIn(name)`)
    }
  }
}
