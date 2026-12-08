import { JobFailure } from '../../lib/pipeline/job_failure.js'
import { BaseModel } from '../../lib/model/index.js'
import { Account } from './account.js'
import { ATTEMPT_STATES, AttemptState, FINISHED_ATTEMPT_STATES } from './attempt_states.js'
import { Download } from './download.js'
import { DownloadConfiguration } from './download_configuration.js'
import { DownloadStateError, NoAccountError } from './errors.js'

/** @typedef {import('./job.js').Job} Job */

const { QUEUED, READING, SENDING, PAUSED, CANCELLED, INTERRUPTED, FAILED, ON_YOUR_REMARKABLE } = AttemptState

// A job that is not running maps to the attempt's state by its status alone.
const STATE_FOR_JOB_STATUS = Object.freeze({
  pending: QUEUED,
  paused: PAUSED,
  cancelled: CANCELLED,
  failed: FAILED,
  succeeded: ON_YOUR_REMARKABLE
})
// A running job maps by its lane: the fetch lane reads the document (fetch and parse), the send lane sends it.
const RUNNING = 'running'
const STATE_FOR_RUNNING_LANE = Object.freeze({ fetch: READING, send: SENDING })

// The reason the send stage gives when no account is connected (DL-15): an attempt started without one
// fails with it at once, and may be retried once connected.
const NO_ACCOUNT_FAILURE = new JobFailure({ stage: 'send', reason: 'NO_ACCOUNT', retryable: true, transient: false, retries: 0, details: {} })

/** @returns {Date} */
const systemClock = () => new Date()

/**
 * One try at a download: where it goes and under which name, the
 * configuration and account it used, its state, progress, failure and log
 * (DA-1, DA-2). Each attempt runs as one `Job`, which the background worker
 * moves from lane to lane; the attempt is what the reader sees and keeps,
 * with no limit (HI-1), after the job is gone. It points at its download and
 * its job by id, and keeps its download's `state` the same as its own while it
 * is the latest. See docs/design/models.md#attempt.
 *
 * Its name and log may hold what is the reader's: never logged nor put in an
 * error message (SE-5).
 *
 * @example
 * const attempt = await download.latestAttempt()
 * await attempt.recordJob(job)               // 'reading' while the job runs in the fetch lane
 * await attempt.recordProgress({ done: 5242880, total: 10485760 })
 * await attempt.recordDocument({ format: 'pdf', sizeBytes: 10485760 })
 * await attempt.appendLog('info   fetch: started')
 */
export class Attempt extends BaseModel {
  static {
    this.storedIn('attempts')
    this.attribute('downloadId', String, { required: true })
    // The job running it; null when it never queued, as no account was connected.
    this.attribute('jobId', String)
    // 1, 2, … within its download.
    this.attribute('number', Number, { required: true })
    this.attribute('state', String, { required: true, in: ATTEMPT_STATES, default: QUEUED })
    // Where it goes on the reMarkable and its name there (DA-1).
    this.attribute('folderPath', String, { required: true })
    this.attribute('documentName', String, { required: true })
    // The configuration it used, as plain data: it stays as it was when the configuration changes. null until
    // given, so `required` can tell.
    this.attribute('configuration', Object, { required: true, default: () => null })
    // The account it was sent for; null when none was connected.
    this.attribute('accountId', String)
    // `{ done, total }` bytes; null until the first progress. Functions, as a null default would give an
    // Object attribute its empty value, `{}`.
    this.attribute('progress', Object, { default: () => null })
    // The job's failure, as plain data; null unless it failed.
    this.attribute('failure', Object, { default: () => null })
    // Once the document is read.
    this.attribute('format', String)
    this.attribute('sizeBytes', Number)
    // The reMarkable document, once sent (DL-13).
    this.attribute('documentId', String)
    // Its log lines, raw text (DA-2).
    this.attribute('log', Array)
    // ISO 8601.
    this.attribute('startedAt', String, { required: true })
    this.attribute('finishedAt', String)
  }

  /**
   * Starts the next attempt of a download and saves it, with the
   * configuration in use for its link and the connected account (UC8): to
   * the reader's folder, or else the configuration's, under the download's
   * name. It is queued; with no account connected it fails at once with
   * `NO_ACCOUNT`, which may be retried after connecting (DL-15). It creates no
   * job: the Downloads managers do, with the worker.
   *
   * @param {object} options
   * @param {Download} options.download the download it tries, saved
   * @param {number} options.number its number within the download
   * @param {() => Date} [options.now] the clock, replaceable in tests
   * @returns {Promise<Attempt>} the attempt, saved
   */
  static async begin ({ download, number, now = systemClock }) {
    const [configuration, account] = await Promise.all([DownloadConfiguration.forLink(download.link), Attempt.#connectedAccount()])
    const startedAt = now().toISOString()
    const attempt = new Attempt({
      downloadId: download.id,
      number,
      folderPath: download.folderPath ?? configuration.folderPath,
      documentName: download.name,
      configuration: configuration.toObject(),
      accountId: account?.id ?? null,
      startedAt
    })
    if (account === null) {
      attempt.state = FAILED
      attempt.failure = { ...NO_ACCOUNT_FAILURE }
      attempt.finishedAt = startedAt
    }
    await attempt.save()
    return attempt
  }

  /** @returns {Promise<Account | null>} the connected account; `null` when there is none */
  static async #connectedAccount () {
    try {
      return await Account.connected()
    } catch (error) {
      // No account is not an error here: the attempt records it as its failure (DL-15).
      if (error instanceof NoAccountError) return null
      throw error
    }
  }

  /** @returns {boolean} whether it ended: cancelled, interrupted, failed or on the reMarkable */
  get finished () {
    return FINISHED_ATTEMPT_STATES.includes(this.state)
  }

  /** @returns {boolean} whether it may be tried again: cancelled, interrupted, or failed for a reason that may pass (SH-2, SH-9) */
  get retryable () {
    return this.state === CANCELLED || this.state === INTERRUPTED || (this.state === FAILED && this.failure.retryable)
  }

  /**
   * Records where the job running it stands: its state, from the job's
   * status and lane, the job's failure when it failed, and when it finished.
   * Its download's `state` follows, so a search finds it.
   *
   * @param {Job} job the job running it
   * @param {object} [options]
   * @param {() => Date} [options.now] the clock, replaceable in tests
   * @returns {Promise<boolean>} whether it was valid and saved
   * @throws {DownloadStateError} when it is finished
   */
  async recordJob (job, { now = systemClock } = {}) {
    this.#validateIsNotFinished('record its job')
    this.jobId = job.id
    this.state = job.status === RUNNING ? STATE_FOR_RUNNING_LANE[job.lane] : STATE_FOR_JOB_STATUS[job.status]
    if (this.state === FAILED) this.failure = job.failure
    if (this.finished) this.finishedAt = now().toISOString()
    if (!(await this.save())) return false

    const download = await Download.find(this.downloadId)
    download.state = this.state
    return download.save()
  }

  /**
   * Records how much of the document has come or gone, in bytes.
   *
   * @param {object} progress
   * @param {number} progress.done
   * @param {number} progress.total
   * @returns {Promise<boolean>} whether it was valid and saved
   * @throws {DownloadStateError} when it is finished
   */
  async recordProgress ({ done, total }) {
    this.#validateIsNotFinished('record its progress')
    this.progress = { done, total }
    return this.save()
  }

  /**
   * Records what is known of the document: its format and size once read,
   * its reMarkable document once sent (DL-13). What is not given is kept.
   *
   * @param {object} document
   * @param {string} [document.documentId] the reMarkable document's id
   * @param {string} [document.format] `'pdf'` or `'epub'`
   * @param {number} [document.sizeBytes]
   * @returns {Promise<boolean>} whether it was valid and saved
   * @throws {DownloadStateError} when it is finished
   */
  async recordDocument ({ documentId = this.documentId, format = this.format, sizeBytes = this.sizeBytes }) {
    this.#validateIsNotFinished('record its document')
    this.documentId = documentId
    this.format = format
    this.sizeBytes = sizeBytes
    return this.save()
  }

  /**
   * Adds a line to its log (DA-2), finished or not: what happened as it ended
   * is logged after.
   *
   * @param {string} line raw text, as the logger writes it
   * @returns {Promise<boolean>} whether it was valid and saved
   */
  async appendLog (line) {
    this.log = [...this.log, line]
    return this.save()
  }

  /**
   * @param {string} move what it is asked to record, for the message
   * @throws {DownloadStateError} when it is finished
   */
  #validateIsNotFinished (move) {
    if (this.finished) throw new DownloadStateError(`Attempt "${this.id}" is ${this.state}: it cannot ${move}`)
  }
}
