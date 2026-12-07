import { RunningJob } from './running_job.js'
import { WaitQueue } from './wait_queue.js'

/** @typedef {import('../../lib/pipeline/index.js').Pipeline} Pipeline */
/** @typedef {import('../models/job.js').Job} Job */

/**
 * A pipeline the background worker runs jobs through, at most `concurrency`
 * at once, and the jobs running in it now. A job that gets through goes on
 * to the `next` lane, if there is one. See docs/design/workers.md.
 *
 * @example
 * const fetching = new Lane({ name: 'fetch', pipeline: new Pipeline({ stages: [FetchStage.using({ transfers, siteAccess }), CheckStage.using({ transfers })] }), concurrency: FETCH_CONCURRENCY, next: 'send' })
 * fetching.hasFreeSlot          // true
 * const job = await fetching.nextJob()
 * const running = fetching.occupy(job.id)
 */
export class Lane {
  /** @type {WaitQueue} */
  #queue
  /** @type {Map<string, RunningJob>} the jobs running in the lane, by id */
  #running = new Map()

  /**
   * @param {object} options
   * @param {string} options.name what jobs record as their lane (`'fetch'`)
   * @param {Pipeline} options.pipeline the stages a job goes through in the lane
   * @param {number} options.concurrency how many jobs may run in the lane at once; one named constant per
   *   lane (`FETCH_CONCURRENCY`)
   * @param {string | null} [options.next] the name of the lane a job goes on to; null for the last one
   */
  constructor ({ name, pipeline, concurrency, next = null }) {
    /** @type {string} */
    this.name = name
    /** @type {Pipeline} */
    this.pipeline = pipeline
    /** @type {number} */
    this.concurrency = concurrency
    /** @type {string | null} */
    this.next = next
    this.#queue = new WaitQueue({ lane: name })
  }

  /** @returns {boolean} whether one more job may run in the lane */
  get hasFreeSlot () {
    return this.#running.size < this.concurrency
  }

  /** @returns {Promise<Job | null>} the pending job whose turn it is in the lane; null when there is none */
  async nextJob () {
    return this.#queue.next()
  }

  /**
   * Takes a slot for the job.
   *
   * @param {string} jobId
   * @returns {RunningJob} what pauses or cancels its run, and knows its last status
   */
  occupy (jobId) {
    const running = new RunningJob()
    this.#running.set(jobId, running)
    return running
  }

  /**
   * Frees the job's slot. Releasing a job that holds none does nothing.
   *
   * @param {string} jobId
   */
  release (jobId) {
    this.#running.get(jobId)?.free()
    this.#running.delete(jobId)
  }

  /**
   * @param {string} jobId
   * @returns {RunningJob | null} the job, while it runs in the lane; null otherwise
   */
  runningJob (jobId) {
    return this.#running.get(jobId) ?? null
  }
}
