import { include } from '../../lib/declarations/index.js'
import { JobFailure } from '../../lib/pipeline/job_failure.js'
import { BaseModel } from '../../lib/models/index.js'
import { Account } from './account.js'
import { ATTEMPT_STATES, AttemptState, FINISHED_ATTEMPT_STATES } from './attempt_states.js'
import { Download } from './download.js'
import { DownloadConfiguration } from './download_configuration.js'
import { DownloadStateError, NoAccountError } from './errors.js'
import { Loggable } from './mixins/loggable.js'

/** @typedef {import('./job.js').Job} Job */

/**
 * @typedef {object} AttemptStep one stage the attempt entered (DA-2)
 * @property {string} stage the stage's name (`'fetch'`, `'parse'`, `'send'`)
 * @property {string} state the attempt's word while in it (`'reading'`); `'paused'`, `'cancelled'` or `'failed'`
 *   when it closed without getting through
 * @property {string} startedAt ISO 8601
 * @property {string | null} endedAt ISO 8601; null while the attempt is in it
 * @property {string | null} detail the failure's reason when it failed in it
 * @property {number | null} percent how much of it is done, 0 to 100; null until its first progress
 */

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

// A running job's step names the stage it is in: `running:<stage>`, or `retrying:<stage>` while it waits to
// run it again. Any other step (`succeeded`, `paused`, …) is in no stage.
const STAGE_STEP = /^(?:running|retrying):(?<stage>.+)$/u
// The states a step closes in when the job did not get through its stage; one that did keeps its word.
const STOPPED_STATES = Object.freeze([PAUSED, CANCELLED, FAILED])
const FULL_PERCENT = 100
// What the reader may do to an attempt, by its state: once sending has started it can no longer be paused
// nor cancelled, and finishes (UC9, UC11); only a paused one resumes as itself (UC10).
const PAUSABLE_STATES = Object.freeze([QUEUED, READING])
const CANCELLABLE_STATES = Object.freeze([QUEUED, READING, PAUSED])
const RESUMABLE_STATES = Object.freeze([PAUSED])

/**
 * @param {Job} job
 * @returns {string | null} the stage the job is running in; null when it is not running one
 */
const stageOf = job => job.status === RUNNING ? job.step?.match(STAGE_STEP)?.groups.stage ?? null : null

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
 * It holds logs (`Loggable`): `logger()` writes them, `logs()` reads them, and they go with it.
 * Its name may hold what is the reader's: never logged nor put in an error message (SE-5).
 *
 * @example
 * const attempt = await download.latestAttempt()
 * await attempt.recordJob(job)               // 'reading' while the job runs in the fetch lane
 * await attempt.recordProgress({ done: 5242880, total: 10485760 })
 * await attempt.recordDocument({ format: 'pdf', sizeBytes: 10485760 })
 * attempt.logger().info('fetch: started', { stage: 'fetch' })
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
    // The stages it went through, in order, with their times (DA-2): `AttemptStep`s.
    this.attribute('steps', Array)
    // ISO 8601.
    this.attribute('startedAt', String, { required: true })
    this.attribute('finishedAt', String)
    // Its log (DA-2), kept with no limit (HI-1).
    include(this, Loggable)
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
   * From the job's step, a step opens when the job enters a stage and the
   * open one closes when it leaves it, with the failure's reason when it
   * failed there. Its download's `state` follows, so a search finds it.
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
    const at = now().toISOString()
    this.#recordStage(stageOf(job), at)
    if (this.finished) this.finishedAt = at
    return this.#saveWithItsDownload()
  }

  /**
   * Pauses it where it is, keeping its progress (UC9): the step it is in
   * closes as paused. Its download's `state` follows.
   *
   * @param {object} [options]
   * @param {() => Date} [options.now] the clock, replaceable in tests
   * @returns {Promise<boolean>} whether it was valid and saved
   * @throws {DownloadStateError} unless it is queued or reading: once sending has started it finishes
   */
  async pause ({ now = systemClock } = {}) {
    this.#validateStateIn(PAUSABLE_STATES, 'be paused')
    this.state = PAUSED
    this.#recordStage(null, now().toISOString())
    return this.#saveWithItsDownload()
  }

  /**
   * Cancels it (UC11): it ends as cancelled, the step it is in closing so,
   * and may be tried again. Its download's `state` follows.
   *
   * @param {object} [options]
   * @param {() => Date} [options.now] the clock, replaceable in tests
   * @returns {Promise<boolean>} whether it was valid and saved
   * @throws {DownloadStateError} unless it is queued, reading or paused: once sending has started it finishes
   */
  async cancel ({ now = systemClock } = {}) {
    this.#validateStateIn(CANCELLABLE_STATES, 'be cancelled')
    const at = now().toISOString()
    this.state = CANCELLED
    this.#recordStage(null, at)
    this.finishedAt = at
    return this.#saveWithItsDownload()
  }

  /**
   * Resumes it from its progress (UC10): it is queued again, for the worker
   * to go on with. Its download's `state` follows.
   *
   * @returns {Promise<boolean>} whether it was valid and saved
   * @throws {DownloadStateError} unless it is paused
   */
  async resume () {
    this.#validateStateIn(RESUMABLE_STATES, 'be resumed')
    this.state = QUEUED
    return this.#saveWithItsDownload()
  }

  /**
   * Records how much of the document has come or gone, in bytes, and how
   * much of the open step is done.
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
    const step = this.#openStep
    if (step !== null && total > 0) this.#replaceLastStep({ ...step, percent: Math.floor(done / total * FULL_PERCENT) })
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
   * What every log it writes carries (`Loggable`): its number, never its name nor its folder (SE-5).
   *
   * @returns {Record<string, string | number>}
   */
  loggerContext () {
    return { attempt: this.number }
  }

  /** @returns {AttemptStep | null} the step it is in; null between stages */
  get #openStep () {
    const last = this.steps.at(-1)
    return last !== undefined && last.endedAt === null ? last : null
  }

  /**
   * Opens a step for `stage` unless it is in it already, closing the one it leaves.
   *
   * @param {string | null} stage the stage the job is in; null when it is in none
   * @param {string} at ISO 8601
   */
  #recordStage (stage, at) {
    const open = this.#openStep
    if (open !== null && open.stage === stage) return

    if (open !== null) {
      const stopped = STOPPED_STATES.includes(this.state)
      this.#replaceLastStep({
        ...open,
        state: stopped ? this.state : open.state,
        endedAt: at,
        detail: this.state === FAILED ? this.failure.reason : null
      })
    }
    if (stage !== null) {
      this.steps = [...this.steps, { stage, state: this.state, startedAt: at, endedAt: null, detail: null, percent: null }]
    }
  }

  /** @param {AttemptStep} step what the last step becomes */
  #replaceLastStep (step) {
    this.steps = [...this.steps.slice(0, -1), step]
  }

  /**
   * Saves it, then gives its download its state, so a search finds it.
   *
   * @returns {Promise<boolean>} whether both were valid and saved
   */
  async #saveWithItsDownload () {
    if (!(await this.save())) return false

    const download = await Download.find(this.downloadId)
    download.state = this.state
    return download.save()
  }

  /**
   * @param {string[]} states the states the move applies to
   * @param {string} move what it is asked to do, for the message
   * @throws {DownloadStateError} when it is in none of them
   */
  #validateStateIn (states, move) {
    if (!states.includes(this.state)) throw new DownloadStateError(`Attempt "${this.id}" is ${this.state}: it cannot ${move}`)
  }

  /**
   * @param {string} move what it is asked to record, for the message
   * @throws {DownloadStateError} when it is finished
   */
  #validateIsNotFinished (move) {
    if (this.finished) throw new DownloadStateError(`Attempt "${this.id}" is ${this.state}: it cannot ${move}`)
  }
}
