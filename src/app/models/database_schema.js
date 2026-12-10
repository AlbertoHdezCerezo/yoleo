import { Database } from '../../lib/storage/index.js'

/**
 * The version of YoLeo's database. Adding a store to `DATABASE_STORES`
 * raises it by one: `Database.open` creates the missing stores on upgrade.
 */
export const DATABASE_VERSION = 4

/**
 * Every store an app model declares with `storedIn` (`src/app/models/`), and
 * the logging library's `Log`'s. A spec fails when a model's store is missing
 * from the list.
 */
export const DATABASE_STORES = Object.freeze(['accounts', 'downloadConfigurations', 'jobs', 'downloads', 'attempts', 'notices', 'logs'])

/**
 * Opens YoLeo's database, the vault the models read and write, for the
 * background and for each page: they share it, as they share an origin.
 *
 * @example
 * BaseModel.useDatabase(openDatabase({ indexedDB: globalThis.indexedDB, logger }))
 *
 * @param {object} options
 * @param {IDBFactory} options.indexedDB
 * @param {import('../../lib/logging/index.js').Logger} options.logger logs a failure to open, by its error's name only (SE-5)
 * @returns {Promise<Database>} the database opening; it rejects with the `StorageError` when it cannot open
 */
export function openDatabase ({ indexedDB, logger }) {
  const opening = Database.open({ version: DATABASE_VERSION, stores: DATABASE_STORES, indexedDB })
  // Logged here, so the failure is not an unhandled rejection; each model operation rejects with it
  opening.catch(error => logger.error(`Could not open the database: ${error.name}`))
  return opening
}
