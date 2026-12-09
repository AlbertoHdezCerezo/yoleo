import { FETCH_CONCURRENCY, FetchStage } from '../downloads/stages/fetch_stage.js'
import { ParseStage } from '../downloads/stages/parse_stage.js'
import { SEND_CONCURRENCY, SendStage } from '../downloads/stages/send_stage.js'
import { RemarkableCloudConnection } from '../utils/remarkable_cloud_connection.js'
import { BackgroundWorker } from '../workers/background_worker.js'
import { Lane } from '../workers/lane.js'
import { FileParser } from '../../lib/files/index.js'
import { Logger, MemoryLogStore } from '../../lib/logging/index.js'
import { Initializer } from '../../lib/managers/index.js'
import { EventBroadcaster, EventRouter } from '../../lib/messaging/index.js'
import { BaseModel } from '../../lib/models/index.js'
import { Pipeline } from '../../lib/pipeline/index.js'
import { WebApi } from '../../lib/remarkable_cloud/web_api/web_api.js'
import { SiteAccess } from '../../lib/site_access/index.js'
import { Database } from '../../lib/storage/index.js'
import { Downloader, TransferHost, Uploader } from '../../lib/transfer/index.js'
import { DATABASE_STORES, DATABASE_VERSION } from '../models/database_schema.js'

/** Added to every log the background writes: it names the background only (SE-5). */
const LOG_CONTEXT = Object.freeze({ context: 'background' })

/**
 * Starts the background: its logger, the database the models use, the event
 * router and broadcaster, which also publishes the models' events, the
 * services every manager shares (the cloud connection, the transfer host
 * and the background worker), and the managers, through `Initializer`.
 * All of it runs synchronously, so the
 * router listens before anything is awaited and the message that woke the
 * background is not lost (code-quality §6). Then the worker pulls, starting
 * the jobs already pending. The database is still opening when it returns:
 * the models, and the worker's pull, wait for it. Building the services
 * sends nothing: the cloud is connected on first use. See
 * docs/design/background.md.
 *
 * @example
 * // src/app/initializers/background.js
 * startBackground({ browser: extensionApi(), managers: Managers })
 *
 * @param {object} options
 * @param {{ runtime: object, permissions: import('../../lib/site_access/site_access.js').PermissionsApi }} options.browser the
 *   browser's extension API, as `extensionApi()` returns it
 * @param {import('../../lib/managers/initializer.js').ManagerNamespaces} options.managers the managers' registry
 * @param {IDBFactory} [options.indexedDB] the browser's by default
 * @param {typeof WebApi.connect} [options.connect] connects to the signed-in cloud account; `WebApi.connect` by
 *   default, a fake in specs
 * @param {typeof fetch} [options.fetch] fetches the documents' files; the browser's by default
 * @throws {import('../../lib/declarations/index.js').DeclarationError} when a manager's declarations are wrong
 */
export const startBackground = ({ browser, managers, indexedDB = globalThis.indexedDB, connect = WebApi.connect, fetch = globalThis.fetch }) => {
  const logger = new Logger({ store: new MemoryLogStore(), context: LOG_CONTEXT })
  BaseModel.useDatabase(openDatabase({ indexedDB, logger }))
  const router = new EventRouter({ runtime: browser.runtime, logger })
  const broadcaster = new EventBroadcaster({ runtime: browser.runtime, logger })
  BaseModel.usePublisher(broadcaster)
  const cloud = new RemarkableCloudConnection({ connect, logger })
  const transfers = transferHost({ cloud, fetch, logger })
  const worker = downloadWorker({ transfers, siteAccess: new SiteAccess({ permissions: browser.permissions }), logger })
  new Initializer({ managers, router, broadcaster, logger, services: { cloud, transfers, worker } }).start()
  // At start-up, the jobs left pending. Logged here, so a database that cannot open is not an unhandled rejection.
  worker.pull().catch(error => logger.error(`Could not start the pending jobs: ${error.name}`))
}

/**
 * The background worker, with the download lanes: fetching and checking the
 * file, several at once, then sending it, one at a time (PE-4). Their stages
 * share the background's transfer host, which holds a file from its fetch
 * to its send (docs/design/workers.md, "Lanes").
 *
 * @param {object} options
 * @param {TransferHost} options.transfers
 * @param {SiteAccess} options.siteAccess
 * @param {Logger} options.logger
 * @returns {BackgroundWorker}
 */
function downloadWorker ({ transfers, siteAccess, logger }) {
  return new BackgroundWorker({
    logger,
    lanes: [
      new Lane({ name: 'fetch', pipeline: new Pipeline({ stages: [FetchStage.using({ transfers, siteAccess }), ParseStage.using({ transfers })] }), concurrency: FETCH_CONCURRENCY, next: 'send' }),
      new Lane({ name: 'send', pipeline: new Pipeline({ stages: [SendStage.using({ transfers })] }), concurrency: SEND_CONCURRENCY })
    ]
  })
}

/**
 * The transfer host, which connects through the background's one cloud
 * connection, so the folders the send stage creates are the ones the
 * folder list knows. Before every send it asks the connection for YoLeo's
 * account, checked then, so a file only goes to YoLeo's account: never to
 * another one signed in to the browser, whose lost access is recorded
 * (DL-15, PA-5; docs/design/transfer.md, "The transfer host").
 *
 * @param {object} options
 * @param {RemarkableCloudConnection} options.cloud
 * @param {typeof fetch} options.fetch
 * @param {Logger} options.logger
 * @returns {TransferHost}
 */
function transferHost ({ cloud, fetch, logger }) {
  return new TransferHost({
    downloader: new Downloader({ fetch, logger }),
    parser: new FileParser(),
    uploader: new Uploader({ logger }),
    connect: () => cloud.checkConnectivity(),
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
