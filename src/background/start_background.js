import { Logger, MemoryLogStore } from '../lib/logging/index.js'
import { Initializer } from '../lib/managers/index.js'
import { EventBroadcaster, EventRouter } from '../lib/messaging/index.js'
import { BaseModel } from '../lib/model/index.js'
import { Database } from '../lib/storage/index.js'
import { DATABASE_STORES, DATABASE_VERSION } from './database_schema.js'

/** Added to every log the background writes: it names the background only (SE-5). */
const LOG_CONTEXT = Object.freeze({ context: 'background' })

/**
 * Starts the background: its logger, the database the models use, the event
 * router and broadcaster, and the managers, through `Initializer`. All of it
 * runs synchronously, so the router listens before anything is awaited and
 * the message that woke the background is not lost (code-quality §6). The
 * database is still opening when it returns: the models wait for it.
 * See docs/design/background.md.
 *
 * @example
 * // src/background/scripts.js
 * startBackground({ browser: extensionApi(), managers: Managers })
 *
 * @param {object} options
 * @param {{ runtime: object }} options.browser the browser's extension API, as `extensionApi()` returns it
 * @param {import('../lib/managers/initializer.js').ManagerNamespaces} options.managers the managers' registry
 * @param {IDBFactory} [options.indexedDB] the browser's by default
 * @throws {import('../lib/declarations/index.js').DeclarationError} when a manager's declarations are wrong
 */
export const startBackground = ({ browser, managers, indexedDB = globalThis.indexedDB }) => {
  const logger = new Logger({ store: new MemoryLogStore(), context: LOG_CONTEXT })
  BaseModel.useDatabase(openDatabase({ indexedDB, logger }))
  const router = new EventRouter({ runtime: browser.runtime, logger })
  const broadcaster = new EventBroadcaster({ runtime: browser.runtime, logger })
  new Initializer({ managers, router, broadcaster, logger }).start()
}

/**
 * @param {object} options
 * @param {IDBFactory} options.indexedDB
 * @param {Logger} options.logger
 * @returns {Promise<Database>} the database opening; it rejects with the `StorageError` when it cannot open
 */
function openDatabase ({ indexedDB, logger }) {
  const opening = Database.open({ version: DATABASE_VERSION, stores: DATABASE_STORES, indexedDB })
  // Logged here, so the failure is not an unhandled rejection; each model operation rejects with it
  opening.catch(error => logger.error(`Could not open the database: ${error.name}`))
  return opening
}
