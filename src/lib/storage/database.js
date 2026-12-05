import { StorageError } from './errors.js'
import { Store } from './store.js'

/** The database every YoLeo record lives in. */
const DEFAULT_NAME = 'yoleo'

/** Every store is keyed by its records' `id`. */
const KEY_PATH = 'id'

/**
 * The vault's database: an IndexedDB database with the stores the app
 * declares. Nothing above the vault touches IndexedDB.
 *
 * @example
 * const database = await Database.open({ version: 1, stores: ['accounts', 'downloads'] })
 * const downloads = database.store('downloads')
 */
export class Database {
  /** @type {IDBDatabase} */
  #connection
  /** @type {string[]} */
  #stores

  /**
   * Opens the database, or creates it. When `version` is higher than the one
   * on disk, the upgrade creates every declared store that is missing. It
   * never deletes a store: removing data is a migration, written when one is
   * needed.
   *
   * @param {object} options
   * @param {string} [options.name] the database's name, `yoleo` by default
   * @param {number} options.version the version the declared stores belong to
   * @param {string[]} options.stores the names of every store the app uses
   * @param {IDBFactory} [options.indexedDB] the browser's by default
   * @returns {Promise<Database>}
   * @throws {StorageError} when the browser refuses to open it, or another
   *   tab holds an older version open and blocks the upgrade
   */
  static async open ({ name = DEFAULT_NAME, version, stores, indexedDB = globalThis.indexedDB }) {
    const connection = await new Promise((resolve, reject) => {
      let blocked = false
      const request = indexedDB.open(name, version)

      request.onupgradeneeded = () => {
        // The caller already has its error: a rejected open changes nothing.
        if (blocked) {
          request.transaction.abort()
          return
        }
        const upgrading = request.result
        stores
          .filter((store) => !upgrading.objectStoreNames.contains(store))
          .forEach((store) => upgrading.createObjectStore(store, { keyPath: KEY_PATH }))
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => {
        reject(new StorageError(`Could not open database "${name}" at version ${version} (${request.error?.name})`))
      }
      request.onblocked = () => {
        blocked = true
        reject(new StorageError(`Could not open database "${name}" at version ${version}: another tab holds an older version open`))
      }
    })
    return new Database({ connection, stores })
  }

  /**
   * Use `Database.open`.
   *
   * @param {object} options
   * @param {IDBDatabase} options.connection the open database
   * @param {string[]} options.stores the declared store names
   */
  constructor ({ connection, stores }) {
    this.#connection = connection
    this.#stores = stores
  }

  /**
   * @param {string} name one of the stores declared when opening
   * @returns {Store}
   * @throws {StorageError} when the store was not declared
   */
  store (name) {
    this.#validateStoreIsDeclared(name)
    return new Store({ connection: this.#connection, name })
  }

  /** @param {string} name */
  #validateStoreIsDeclared (name) {
    if (!this.#stores.includes(name)) {
      throw new StorageError(`Store "${name}" was not declared when opening the database`)
    }
  }
}
