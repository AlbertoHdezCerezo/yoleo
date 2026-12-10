import { AttemptLogStore } from '../downloads/attempt_log_store.js'
import { DownloadRecorder } from '../downloads/download_recorder.js'
import { FETCH_CONCURRENCY, FetchStage } from '../downloads/stages/fetch_stage.js'
import { ParseStage } from '../downloads/stages/parse_stage.js'
import { SEND_CONCURRENCY, SendStage } from '../downloads/stages/send_stage.js'
import { JobQueued } from '../events/jobs/job_queued.js'
import { RemarkableCloudConnection } from '../utils/remarkable_cloud_connection.js'
import { BackgroundWorker } from '../workers/background_worker.js'
import { Lane } from '../workers/lane.js'
import { Logger, MemoryLogStore } from '../../lib/logging/index.js'
import { EventBroadcaster, EventRouter, MessageClient } from '../../lib/messaging/index.js'
import { BaseModel } from '../../lib/models/index.js'
import { Pipeline } from '../../lib/pipeline/index.js'
import { WebApi } from '../../lib/remarkable_cloud/web_api/web_api.js'
import { SiteAccess } from '../../lib/site_access/index.js'
import { Downloader, TransferHost, Uploader } from '../../lib/transfer/index.js'
import { openDatabase } from '../models/database_schema.js'

/** Added to every log the background writes: it names the background only (SE-5). */
const LOG_CONTEXT = Object.freeze({ context: 'background' })

/**
 * Starts the background: its logger, the database the models use, the event
 * router and broadcaster, which also publishes the models' events, and the
 * background worker with the cloud connection and the transfer host its
 * stages share, and the `DownloadRecorder`, which writes what the worker's
 * download jobs do onto their attempts. All of it runs synchronously, so the
 * router listens, and the worker hears `JobQueued` from the pages, before
 * anything is awaited: the message that woke the background is not lost
 * (code-quality §6). Then the worker pulls, starting the jobs already
 * pending. The database is still opening when it returns: the models, and
 * the worker's pull, wait for it. Building the worker sends nothing: the
 * cloud is connected on first use. The managers run in the pages, not here.
 * See docs/design/background.md.
 *
 * @example
 * // src/app/initializers/background.js
 * startBackground({ browser: extensionApi() })
 *
 * @param {object} options
 * @param {{ runtime: object, permissions: import('../../lib/site_access/site_access.js').PermissionsApi }} options.browser the
 *   browser's extension API, as `extensionApi()` returns it
 * @param {IDBFactory} [options.indexedDB] the browser's by default
 * @param {typeof WebApi.connect} [options.connect] connects to the signed-in cloud account; `WebApi.connect` by
 *   default, a fake in specs
 * @param {typeof fetch} [options.fetch] fetches the documents' files; the browser's by default
 */
export const startBackground = ({ browser, indexedDB = globalThis.indexedDB, connect = WebApi.connect, fetch = globalThis.fetch }) => {
  const store = new MemoryLogStore()
  const logger = new Logger({ store, context: LOG_CONTEXT })
  BaseModel.useDatabase(openDatabase({ indexedDB, logger }))
  const router = new EventRouter({ runtime: browser.runtime, logger })
  const broadcaster = new EventBroadcaster({ runtime: browser.runtime, logger })
  BaseModel.usePublisher(broadcaster)
  const cloud = new RemarkableCloudConnection({ connect, logger })
  const transfers = transferHost({ cloud, fetch, logger })
  const recorder = new DownloadRecorder({ broadcaster, logger })
  const worker = downloadWorker({ transfers, siteAccess: new SiteAccess({ permissions: browser.permissions }), recorder, store })
  // Logged here, so a database that cannot open is not an unhandled rejection.
  const pull = () => worker.pull().catch(error => logger.error(`Could not start the pending jobs: ${error.name}`))
  router.listen()
  // A page saved a job pending: the vault tells nobody, so the page does.
  JobQueued.subscribe(new MessageClient({ runtime: browser.runtime, sender: 'background', logger }), pull)
  // At start-up, the jobs left pending.
  pull()
}

/**
 * The background worker, with the download lanes: fetching and checking the
 * file, several at once, then sending it, one at a time (PE-4). Their stages
 * share the background's transfer host, which holds a file from its fetch
 * to its send (docs/design/workers.md, "Lanes"). The recorder hears every
 * change and progress of a job, and every line it logs, which also goes to
 * the background's log store.
 *
 * @param {object} options
 * @param {TransferHost} options.transfers
 * @param {SiteAccess} options.siteAccess
 * @param {DownloadRecorder} options.recorder
 * @param {MemoryLogStore} options.store the background's log store
 * @returns {BackgroundWorker}
 */
function downloadWorker ({ transfers, siteAccess, recorder, store }) {
  return new BackgroundWorker({
    logger: new Logger({ store: new AttemptLogStore({ store, recorder }), context: LOG_CONTEXT }),
    onJobChange: job => recorder.recordJob(job),
    onJobProgress: (job, progress) => recorder.recordProgress(job, progress),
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
    uploader: new Uploader({ logger }),
    connect: () => cloud.checkConnectivity(),
    logger
  })
}
