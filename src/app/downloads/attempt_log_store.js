import { BaseLogStore } from '../../lib/logging/index.js'

/** @typedef {import('../../lib/logging/index.js').Log} Log */
/** @typedef {import('./download_recorder.js').DownloadRecorder} DownloadRecorder */

/**
 * The background worker's log store: it keeps every log in the background's
 * own store, and has the recorder add each line a job wrote (its context
 * names the job, `jobId`) to that job's attempt, so each attempt keeps its
 * log (DA-2). See docs/design/downloads.md#starting-recording-and-listing.
 *
 * @example
 * const worker = new BackgroundWorker({ lanes, logger: new Logger({ store: new AttemptLogStore({ store, recorder }), context }) })
 */
export class AttemptLogStore extends BaseLogStore {
  /** @type {BaseLogStore} */
  #store
  /** @type {DownloadRecorder} */
  #recorder

  /**
   * @param {object} options
   * @param {BaseLogStore} options.store the background's own store, which keeps every log
   * @param {DownloadRecorder} options.recorder records a job's lines on its attempt
   */
  constructor ({ store, recorder }) {
    super()
    this.#store = store
    this.#recorder = recorder
  }

  /** @param {Log} log registered */
  saveLogInStore (log) {
    this.#store.saveLogInStore(log)
    // Not awaited: logging never waits for the vault, and the recorder reports its own failures.
    if (log.context.jobId !== undefined) this.#recorder.recordLog(log)
  }

  /** @returns {Log[]} every log the background's store keeps, oldest first */
  list () {
    return this.#store.list()
  }
}
