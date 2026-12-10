import { BaseStage, Cancel } from '../../../lib/pipeline/index.js'
import { WebApi } from '../../../lib/remarkable_cloud/web_api/web_api.js'
import { FileTooLargeError, NetworkError, SiteRefusedError } from '../../../lib/transfer/index.js'
import { AttemptProgress } from '../attempt_progress.js'

/** @typedef {import('../../../lib/transfer/index.js').TransferHost} TransferHost */
/** @typedef {import('../../../lib/site_access/index.js').SiteAccess} SiteAccess */
/** @typedef {import('../../../lib/transfer/index.js').HeldFile} HeldFile */
/** @typedef {import('../../../lib/transfer/downloader.js').DownloadProgress} DownloadProgress */
/** @typedef {import('../../../lib/pipeline/base_stage.js').StageProgress} StageProgress */

/** How many fetches the background worker's fetch lane runs at once (PE-4). */
export const FETCH_CONCURRENCY = 3

// The statuses a site answers with when it wants the reader signed in, and when the file is not there.
const SIGN_IN_STATUSES = [401, 403]
const NOT_FOUND_STATUSES = [404, 410]

/**
 * The first stage of a download: the transfer host fetches the file at the
 * job's link and holds it, and every way the fetch can fail becomes a reason
 * the user understands, saying whether Try again can help (SH-1, SH-2). A
 * lost connection is retried on its own (PE-6). A site the reader has not
 * granted YoLeo access to fails at once, without fetching (SE-9). It can be
 * paused, and then continues where it stopped when the site allows it
 * (DL-16), and cancelled, dropping what it had fetched (DL-17). See
 * docs/design/downloads.md.
 *
 * The transfer host and the site access are given when the pipeline is
 * built, with `FetchStage.using`, since the pipeline builds a stage for each
 * run itself. The link is the user's: used, never logged (SE-5).
 *
 * @example
 * const pipeline = new Pipeline({ stages: [FetchStage.using({ transfers, siteAccess }), ParseStage.using({ transfers })] })
 * // context { link, sizeLimit } → { file }, a HeldFile
 */
export class FetchStage extends BaseStage {
  static {
    this.named('fetch')
    this.label('Getting the document')
    this.pausable()
    this.cancellable()
    this.fails('NO_SITE_ACCESS', { retryable: true })
    this.fails('NO_CONNECTION', { retryable: true, transient: true })
    this.fails('SITE_UNREACHABLE', { retryable: true, transient: true })
    this.fails('SIGN_IN_NEEDED', { retryable: true })
    this.fails('NOT_FOUND', { retryable: false })
    this.fails('SITE_REFUSED', { retryable: false })
    this.fails('OVER_SIZE_LIMIT', { retryable: true })
    this.fails('OVER_CLOUD_LIMIT', { retryable: false })
  }

  /** @type {TransferHost} */
  #transfers
  /** @type {SiteAccess} */
  #siteAccess
  /** @type {() => boolean} */
  #isOnline

  /**
   * The stage class to give the pipeline: a FetchStage whose every instance
   * fetches through `transfers`, from the sites `siteAccess` says it may.
   *
   * @param {object} dependencies
   * @param {TransferHost} dependencies.transfers fetches and holds the files
   * @param {SiteAccess} dependencies.siteAccess whether YoLeo may fetch from a link's site
   * @param {() => boolean} [dependencies.isOnline] whether the browser has a connection
   * @returns {typeof FetchStage}
   */
  static using ({ transfers, siteAccess, isOnline }) {
    return class extends this {
      constructor () {
        super({ transfers, siteAccess, isOnline })
      }
    }
  }

  /**
   * The largest file the fetch accepts: the configuration's size limit
   * (DL-14), but never more than the cloud takes (DL-18, PE-3). The
   * Downloader stops at it.
   *
   * @param {object} context
   * @param {number | null} context.sizeLimit the configuration's size limit in bytes; null for none
   * @returns {number} in bytes
   */
  static maxBytes ({ sizeLimit }) {
    return Math.min(sizeLimit ?? Infinity, WebApi.FILE_SIZE_LIMIT)
  }

  /**
   * @param {object} dependencies
   * @param {TransferHost} dependencies.transfers fetches and holds the files
   * @param {SiteAccess} dependencies.siteAccess whether YoLeo may fetch from a link's site
   * @param {() => boolean} [dependencies.isOnline] whether the browser has a connection; `navigator.onLine` unless given
   */
  constructor ({ transfers, siteAccess, isOnline = () => navigator.onLine }) {
    super()
    this.#transfers = transfers
    this.#siteAccess = siteAccess
    this.#isOnline = isOnline
  }

  /**
   * Has the transfer host fetch the file and hold it for the job, reporting
   * its progress as it comes, also onto the attempt the job runs. Without the site's access, the browser would
   * block the fetch as if the site were down, so it fails at once instead.
   *
   * When `signal` aborts, the host stops and keeps what it fetched: a pause
   * leaves it there for `resuming` to continue from; a cancel drops it.
   *
   * @param {object} context
   * @param {string} context.attemptId the attempt the job runs
   * @param {string} context.link the file's address; never logged
   * @param {number | null} context.sizeLimit the configuration's size limit in bytes; null for none
   * @param {object} tools
   * @param {string} tools.jobId the job the file is held for
   * @param {(progress: StageProgress) => void} tools.onProgress
   * @param {AbortSignal} tools.signal aborts with a `Pause` or a `Cancel`
   * @param {boolean} tools.resuming whether the fetch was paused in the middle and continues
   * @returns {Promise<{ file: HeldFile }>} merged into the context for the parse stage
   * @throws {import('../../../lib/pipeline/index.js').StageFailure} for one of the reasons declared above
   * @throws {import('../../../lib/pipeline/index.js').Interruption} `signal.reason`, when `signal` aborts
   * @throws {unknown} anything else the host throws, unchanged: the pipeline makes it `INTERNAL`
   */
  async run ({ attemptId, link, sizeLimit }, { jobId, onProgress, signal, resuming }) {
    if (!await this.#siteAccess.has(link)) throw this.failure('NO_SITE_ACCESS')

    const progress = await AttemptProgress.of(attemptId, { stage: 'fetch' })
    try {
      const file = await this.#transfers.download(jobId, link, {
        resume: resuming,
        maxBytes: FetchStage.maxBytes({ sizeLimit }),
        signal,
        onProgress: (fetched) => {
          onProgress(stageProgressOf(fetched))
          progress.report(fetched)
        }
      })
      return { file }
    } catch (error) {
      // A cancelled download is not continued: nothing it fetched is kept.
      if (error instanceof Cancel) this.#transfers.release(jobId)
      throw this.#failureFor(error)
    } finally {
      await progress.settled()
    }
  }

  /**
   * @param {unknown} error what the transfer host threw
   * @returns {unknown} the stage's failure for it, or the error itself when it is not a fetch's (a
   *   `Pause` or a `Cancel` among them)
   */
  #failureFor (error) {
    if (error instanceof NetworkError) return this.failure(this.#isOnline() ? 'SITE_UNREACHABLE' : 'NO_CONNECTION')
    if (error instanceof SiteRefusedError) return this.failure(refusalReasonFor(error.status), { status: error.status })
    if (error instanceof FileTooLargeError) return this.failure(oversizeReasonFor(error.limit), { size: error.size, limit: error.limit })
    return error
  }
}

/**
 * @param {DownloadProgress} progress
 * @returns {StageProgress} with a fraction of 0 while the site has not said the file's size
 */
function stageProgressOf ({ done, total }) {
  if (total === null) return { fraction: 0, done }
  return { fraction: done / total, done, total }
}

/**
 * @param {number} status the site's HTTP status
 * @returns {string}
 */
function refusalReasonFor (status) {
  if (SIGN_IN_STATUSES.includes(status)) return 'SIGN_IN_NEEDED'
  if (NOT_FOUND_STATUSES.includes(status)) return 'NOT_FOUND'
  return 'SITE_REFUSED'
}

/**
 * Only a limit below the cloud's is the configuration's, which the user can raise.
 *
 * @param {number} limit the size the file went over
 * @returns {string}
 */
function oversizeReasonFor (limit) {
  return limit < WebApi.FILE_SIZE_LIMIT ? 'OVER_SIZE_LIMIT' : 'OVER_CLOUD_LIMIT'
}
