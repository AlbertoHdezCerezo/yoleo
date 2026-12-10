import { DownloadChanged } from '../events/downloads/download_changed.js'
import { Attempt } from '../models/attempt.js'
import { Download } from '../models/download.js'
import { Job, JobType } from '../models/job.js'

/** @typedef {import('../../lib/logging/index.js').Log} Log */
/** @typedef {import('../../lib/logging/index.js').Logger} Logger */
/** @typedef {import('../../lib/messaging/index.js').EventBroadcaster} EventBroadcaster */
/** @typedef {import('../../lib/pipeline/job_progress.js').JobProgress} JobProgress */

/** A download's progress is recorded and published at most this often, so the pages are not flooded (DL-12). */
export const PROGRESS_INTERVAL_MS = 500

/** Who the broadcasts are from. */
const BACKGROUND = 'background'

const RUNNING = 'running'

/**
 * Writes what the background worker does to each download job onto the
 * attempt the job runs, and tells every open page with `DownloadChanged`
 * (DA-1, DA-2, DL-12): its state and steps, its progress, the document once
 * read and once sent (DL-13), and its log. It finds the attempt by the id in
 * the job's input, and ignores jobs of other types. The writes to one
 * attempt go one after another, as `steps` and `lines` are saved whole
 * (docs/design/models.md#attempt). See
 * docs/design/downloads.md#starting-recording-and-listing.
 *
 * It logs only error names and job ids, never a link or a name (SE-5).
 *
 * @example
 * const recorder = new DownloadRecorder({ broadcaster, logger })
 * new BackgroundWorker({ lanes, logger, onJobChange: job => recorder.recordJob(job), onJobProgress: (job, progress) => recorder.recordProgress(job, progress) })
 */
export class DownloadRecorder {
  /** @type {EventBroadcaster} */
  #broadcaster
  /** @type {Logger} */
  #logger
  /** @type {() => number} */
  #now
  /** @type {Map<string, Promise<void>>} each job's last write, which its next one waits for */
  #writes = new Map()
  /** @type {Map<string, number>} when each running job's progress was last recorded, in milliseconds */
  #progressRecordedAt = new Map()

  /**
   * @param {object} options
   * @param {EventBroadcaster} options.broadcaster tells the open pages
   * @param {Logger} options.logger where a log line that cannot be recorded is reported; never the worker's, whose
   *   lines it records
   * @param {() => number} [options.now] the clock in milliseconds, replaceable in tests
   */
  constructor ({ broadcaster, logger, now = Date.now }) {
    this.#broadcaster = broadcaster
    this.#logger = logger
    this.#now = now
  }

  /**
   * Records a change the worker saved to a download job, for its
   * `onJobChange`: the document's format and size once the fetch lane read
   * it, and its reMarkable document once sent (DL-13); then the job's
   * status, lane and step, as the attempt's state and steps.
   *
   * @param {Job} job
   * @returns {Promise<void>}
   * @throws {import('../models/errors.js').DownloadStateError} when the attempt has finished
   * @throws {import('../../lib/storage/index.js').RecordNotFoundError} when the attempt is gone
   */
  async recordJob (job) {
    if (job.type !== JobType.DOWNLOAD) return
    if (job.status !== RUNNING) this.#progressRecordedAt.delete(job.id)

    return this.#inTurn(job.id, async () => {
      const attempt = await Attempt.find(job.input.attemptId)
      // Before the job's state: a finished attempt records nothing more.
      await attempt.recordDocument({ format: job.input.format, sizeBytes: job.input.file?.size, documentId: job.output.documentId })
      await attempt.recordJob(job)
      await this.#publish(attempt)
    })
  }

  /**
   * Records how far a running download job's stage is, for the worker's
   * `onJobProgress`, at most every `PROGRESS_INTERVAL_MS`; the progress
   * that completes a stage always is.
   *
   * @param {Job} job running
   * @param {JobProgress} progress
   * @returns {Promise<void>}
   * @throws {import('../../lib/storage/index.js').RecordNotFoundError} when the attempt is gone; the pipeline logs it
   */
  async recordProgress (job, { done, total }) {
    if (job.type !== JobType.DOWNLOAD || !this.#progressIsDue(job.id, total !== undefined && done === total)) return

    return this.#inTurn(job.id, async () => {
      const attempt = await Attempt.find(job.input.attemptId)
      // A site that does not say the file's size gives no total.
      await attempt.recordProgress({ done, total: total ?? null })
      await this.#publish(attempt)
    })
  }

  /**
   * Writes a line the worker logged for a download job as one of its
   * attempt's logs, through the attempt's logger (DA-2). It never rejects: a line that cannot be recorded is reported to
   * the recorder's own logger, by the error's name.
   *
   * @param {Log} log a log whose context names its job (`jobId`)
   * @returns {Promise<void>}
   */
  async recordLog ({ level, content, context: { jobId, stage = null } }) {
    try {
      await this.#inTurn(jobId, async () => {
        const job = await Job.find(jobId)
        if (job.type !== JobType.DOWNLOAD) return

        const attempt = await Attempt.find(job.input.attemptId)
        attempt.logger()[level](content, { stage })
      })
    } catch (error) {
      this.#logger.error(`A job's log line could not be recorded (${error.name})`, { jobId })
    }
  }

  /**
   * Runs the task once the job's earlier writes have ended.
   *
   * @param {string} jobId
   * @param {() => Promise<void>} task
   * @returns {Promise<void>}
   */
  async #inTurn (jobId, task) {
    const turn = (this.#writes.get(jobId) ?? Promise.resolve()).then(task)
    // The next write runs even when this one failed; this one's caller gets the error.
    const settled = turn.catch(() => {})
    this.#writes.set(jobId, settled)
    // Never rejects: `settled` has caught. The job's entry goes once nothing waits behind it.
    settled.then(() => { if (this.#writes.get(jobId) === settled) this.#writes.delete(jobId) })
    return turn
  }

  /**
   * @param {string} jobId
   * @param {boolean} complete whether the progress completes its stage
   * @returns {boolean} whether to record it now; if so, it counts as recorded
   */
  #progressIsDue (jobId, complete) {
    const now = this.#now()
    const last = this.#progressRecordedAt.get(jobId)
    if (!complete && last !== undefined && now - last < PROGRESS_INTERVAL_MS) return false

    this.#progressRecordedAt.set(jobId, now)
    return true
  }

  /**
   * @param {Attempt} attempt
   * @returns {Promise<void>}
   */
  async #publish (attempt) {
    const download = await Download.find(attempt.downloadId)
    await this.#broadcaster.publish(new DownloadChanged({ download: download.toObject(), attempt: attempt.toObject() }, { sender: BACKGROUND }))
  }
}
