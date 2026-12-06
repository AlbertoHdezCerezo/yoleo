import { Logger } from '../../lib/logging/index.js'

/** @typedef {import('./lane.js').Lane} Lane */
/** @typedef {import('../models/job.js').Job} Job */
/** @typedef {import('../../lib/pipeline/outcome.js').Outcome} Outcome */

/**
 * Pulls pending jobs into the free slots of each lane and runs them through
 * the lane's pipeline, recording every step on the job. A job that gets
 * through a lane goes on to the next one, pending; when it ends, the worker
 * pulls again. Each lane runs at most its concurrency of jobs: fetching
 * several files at once, sending one at a time (PE-4). See
 * docs/design/workers.md.
 *
 * @example
 * const worker = new BackgroundWorker({ lanes: [fetching, sending], logger })
 * await worker.pull() // at start-up, and whenever a job is added
 */
export class BackgroundWorker {
  /** @type {Lane[]} */
  #lanes
  /** @type {Logger} */
  #logger
  /** @type {Promise<void>} the last pull, which the next one waits for */
  #lastPull = Promise.resolve()

  /**
   * @param {object} options
   * @param {Lane[]} options.lanes every lane jobs go through; each job records which one it is in
   * @param {Logger} options.logger each job logs to it, with its id and lane in the context
   */
  constructor ({ lanes, logger }) {
    this.#lanes = lanes
    this.#logger = logger
  }

  /**
   * Starts the pending jobs whose turn it is, in every lane with a free slot.
   * Pulls run one after another, so no job is started twice.
   *
   * @returns {Promise<void>} resolved once the jobs are started, not finished
   */
  async pull () {
    const pull = this.#lastPull.then(() => this.#fillEveryLane())
    // The next pull runs even when this one failed; this one's caller gets the error.
    this.#lastPull = pull.catch(() => {})
    return pull
  }

  /** @returns {Promise<void>} */
  async #fillEveryLane () {
    // Each lane takes only its own jobs, so the lanes fill at the same time.
    await Promise.all(this.#lanes.map(lane => this.#fill(lane)))
  }

  /**
   * Starts the lane's next job while it has a free slot and a job pending.
   *
   * @param {Lane} lane
   * @returns {Promise<void>}
   */
  async #fill (lane) {
    if (!lane.hasFreeSlot) return

    const job = await lane.nextJob()
    if (job === null) return

    await job.start()
    lane.occupy(job.id)
    this.#run(lane, job).catch(error => {
      // Only the vault can fail here: the job keeps its last saved state, and the other jobs go on.
      this.#logger.error(`${lane.name}: the job could not be recorded (${error.name})`, { jobId: job.id, lane: lane.name })
    })
    return this.#fill(lane)
  }

  /**
   * @param {Lane} lane
   * @param {Job} job running in the lane
   * @returns {Promise<void>}
   */
  async #run (lane, job) {
    try {
      const outcome = await lane.pipeline.run(
        { id: job.id, input: job.input },
        { logger: this.#loggerFor(job, lane), onChange: ({ status }) => job.recordStep(status) }
      )
      await this.#moveOn(lane, job, outcome)
    } finally {
      lane.release(job.id)
    }
    await this.pull()
  }

  /**
   * Sends the job on to the next lane, or ends it.
   *
   * @param {Lane} lane the lane it went through
   * @param {Job} job
   * @param {Outcome} outcome
   * @returns {Promise<boolean>} whether the job was saved
   */
  async #moveOn (lane, job, { status, failure, output }) {
    if (status === 'failed') return job.fail(failure)
    if (lane.next !== null) return job.moveTo(lane.next, { input: output })
    return job.succeed()
  }

  /**
   * @param {Job} job
   * @param {Lane} lane
   * @returns {Logger} the worker's logger, with the job's id and lane in its context
   */
  #loggerFor (job, lane) {
    const { store, context } = this.#logger
    return new Logger({ store, context: { ...context, jobId: job.id, lane: lane.name } })
  }
}
