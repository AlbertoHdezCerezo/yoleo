import { CloudConnection } from '../app/cloud/index.js'
import { FileParser } from '../lib/files/index.js'
import { Logger, MemoryLogStore } from '../lib/logging/index.js'
import { Initializer } from '../lib/managers/index.js'
import { EventBroadcaster, EventRouter } from '../lib/messaging/index.js'
import { BaseModel } from '../lib/model/index.js'
import { WebApi } from '../lib/remarkable_cloud/web_api/web_api.js'
import { Database } from '../lib/storage/index.js'
import { Downloader, TransferHost, Uploader } from '../lib/transfer/index.js'
import { DATABASE_STORES, DATABASE_VERSION } from './database_schema.js'

/** Added to every log the background writes: it names the background only (SE-5). */
const LOG_CONTEXT = Object.freeze({ context: 'background' })

/**
 * Starts the background: its logger, the database the models use, the event
 * router and broadcaster, the services every manager shares (the cloud
 * connection and the transfer host), and the managers, through
 * `Initializer`. All of it runs synchronously, so the router listens before
 * anything is awaited and the message that woke the background is not lost
 * (code-quality §6). The database is still opening when it returns: the
 * models wait for it. Building the services sends nothing: the cloud is
 * connected on first use. See docs/design/background.md.
 *
 * @example
 * // src/background/scripts.js
 * startBackground({ browser: extensionApi(), managers: Managers })
 *
 * @param {object} options
 * @param {{ runtime: object }} options.browser the browser's extension API, as `extensionApi()` returns it
 * @param {import('../lib/managers/initializer.js').ManagerNamespaces} options.managers the managers' registry
 * @param {IDBFactory} [options.indexedDB] the browser's by default
 * @param {typeof WebApi.connect} [options.connect] connects to the signed-in cloud account; `WebApi.connect` by
 *   default, a fake in specs
 * @param {typeof fetch} [options.fetch] fetches the documents' files; the browser's by default
 * @throws {import('../lib/declarations/index.js').DeclarationError} when a manager's declarations are wrong
 */
export const startBackground = ({ browser, managers, indexedDB = globalThis.indexedDB, connect = WebApi.connect, fetch = globalThis.fetch }) => {
  const logger = new Logger({ store: new MemoryLogStore(), context: LOG_CONTEXT })
  BaseModel.useDatabase(openDatabase({ indexedDB, logger }))
  const router = new EventRouter({ runtime: browser.runtime, logger })
  const broadcaster = new EventBroadcaster({ runtime: browser.runtime, logger })
  const cloud = new CloudConnection({ connect, logger })
  const transfers = transferHost({ cloud, fetch, logger })
  new Initializer({ managers, router, broadcaster, logger, services: { cloud, transfers } }).start()
}

/**
 * The transfer host, which connects through the background's one cloud
 * connection, so the folders the send stage creates are the ones the
 * folder list knows (docs/design/transfer.md, "The transfer host").
 *
 * @param {object} options
 * @param {CloudConnection} options.cloud
 * @param {typeof fetch} options.fetch
 * @param {Logger} options.logger
 * @returns {TransferHost}
 */
function transferHost ({ cloud, fetch, logger }) {
  return new TransferHost({
    downloader: new Downloader({ fetch, logger }),
    parser: new FileParser(),
    uploader: new Uploader({ logger }),
    connect: () => cloud.account(),
    logger
  })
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
