import { Logger } from '../../lib/logging/index.js'
import { Cancel, Pause } from '../../lib/pipeline/index.js'
import { Job } from '../models/job.js'

/** @typedef {import('./lane.js').Lane} Lane */
/** @typedef {import('./running_job.js').RunningJob} RunningJob */
/** @typedef {import('../../lib/pipeline/index.js').Interruption} Interruption */
/** @typedef {import('../../lib/pipeline/outcome.js').Outcome} Outcome */

/**
 * Pulls pending jobs into the free slots of each lane and runs them through
 * the lane's pipeline, recording every step on the job. A job that gets
 * through a lane goes on to the next one, pending; when it ends, the worker
 * pulls again. Each lane runs at most its concurrency of jobs: fetching
 * several files at once, sending one at a time (PE-4). Jobs can be paused,
 * resumed and cancelled (DL-16, DL-17). See docs/design/workers.md.
 *
 * Pulls, pauses, resumes, cancels and a job leaving its lane take turns, one
 * after another, so no job is started twice, or started while it is paused.
 *
 * Every change to a job the worker saves (its status, lane or step) is then
 * told to `onJobChange`, so the attempt the job runs can follow it. A job's
 * lines go to the logger `jobLogger` gives for it, the attempt's own.
 *
 * @example
 * const worker = new BackgroundWorker({
 *   lanes: [fetching, sending],
 *   logger,
 *   jobLogger: async job => (await Attempt.forJob(job)).logger(),
 *   onJobChange: job => Attempt.followJob(job)
 * })
 * await worker.pull() // at start-up, and whenever a page queues a job
 * await worker.pause(jobId)
 * await worker.resume(jobId)
 * await worker.cancel(jobId)
 */
export class BackgroundWorker {
  /** @type {Lane[]} */
  #lanes
  /** @type {Logger} */
  #logger
  /** @type {(job: Job) => Promise<void> | void} */
  #onJobChange
  /** @type {(job: Job) => Promise<Logger | null> | Logger | null} */
  #jobLogger
  /** @type {Promise<unknown>} the last turn, which the next one waits for */
  #lastTurn = Promise.resolve()

  /**
   * @param {object} options
   * @param {Lane[]} options.lanes every lane jobs go through; each job records which one it is in
   * @param {Logger} options.logger the worker's own; a job logs to it, with its id and lane in the context,
   *   unless `jobLogger` gives one
   * @param {(job: Job) => Promise<Logger | null> | Logger | null} [options.jobLogger] the logger a job's lines go
   *   to, the pipeline's among them; null, or nothing given, for the worker's own. When it throws, the job logs
   *   to the worker's own, which also says why
   * @param {(job: Job) => Promise<void> | void} [options.onJobChange] called with the job, and awaited, after each
   *   change to its status, lane or step is saved; nothing unless given. What it throws is logged, and the job
   *   goes on. It is awaited within the worker's turn, so it must not await the worker's own methods (`pull`,
   *   `pause`, …), which would wait for that turn to end
   */
  constructor ({ lanes, logger, jobLogger = () => null, onJobChange = () => {} }) {
    this.#lanes = lanes
    this.#logger = logger
    this.#jobLogger = jobLogger
    this.#onJobChange = onJobChange
  }

  /**
   * Starts the pending jobs whose turn it is, in every lane with a free slot:
   * at start-up, whenever a page queues a job, and whenever a slot frees.
   *
   * @returns {Promise<void>} resolved once the jobs are started, not finished
   */
  async pull () {
    return this.#inTurn(() => this.#fillEveryLane())
  }

  /**
   * Pauses the job: a pending one leaves the line; a running one stops in its
   * stage, or before the next when it was between two lanes. Pausing a job
   * that is paused, or has ended, does nothing.
   *
   * @param {string} jobId
   * @returns {Promise<void>} resolved once the job is saved and its slot freed
   * @throws {import('../../lib/pipeline/index.js').InterruptionRefusedError} while it runs a stage that
   *   cannot be paused; nothing changes
   * @throws {import('../../lib/storage/index.js').RecordNotFoundError} when there is no such job
   */
  async pause (jobId) {
    return this.#interrupt(jobId, new Pause())
  }

  /**
   * Puts a paused job back in line, in its place. When its turn comes, its
   * lane runs it from where it was paused. Resuming a job that is not paused
   * does nothing.
   *
   * @param {string} jobId
   * @returns {Promise<void>} resolved once the job is saved and the worker has pulled
   * @throws {import('../../lib/storage/index.js').RecordNotFoundError} when there is no such job
   */
  async resume (jobId) {
    await this.#inTurn(async () => {
      const job = await Job.find(jobId)
      if (job.status !== 'paused') return

      await this.#save(job, () => job.resume())
      const logger = await this.#loggerFor(job)
      logger.info(`${job.lane}: resumed`)
    })
    await this.pull()
  }

  /**
   * Cancels the job: a pending or paused one at once; a running one when its
   * stage stops, or before the next lane when it was between two. Cancelling
   * a job that has ended does nothing.
   *
   * @param {string} jobId
   * @returns {Promise<void>} resolved once the job is saved and its slot freed
   * @throws {import('../../lib/pipeline/index.js').InterruptionRefusedError} while it runs a stage that
   *   cannot be cancelled; nothing changes
   * @throws {import('../../lib/storage/index.js').RecordNotFoundError} when there is no such job
   */
  async cancel (jobId) {
    return this.#interrupt(jobId, new Cancel())
  }

  /**
   * Runs the task once every earlier turn has ended.
   *
   * @template T
   * @param {() => Promise<T>} task
   * @returns {Promise<T>}
   */
  async #inTurn (task) {
    const turn = this.#lastTurn.then(task)
    // The next turn runs even when this one failed; this one's caller gets the error.
    this.#lastTurn = turn.catch(() => {})
    return turn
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

    await this.#save(job, () => job.start())
    const running = lane.occupy(job.id)
    this.#run(lane, job, running).catch(error => {
      // Only the vault can fail here: the job keeps its last saved state, and the other jobs go on.
      this.#logger.error(`${lane.name}: the job could not be recorded (${error.name})`, { jobId: job.id, lane: lane.name })
    })
    return this.#fill(lane)
  }

  /**
   * @param {Lane} lane
   * @param {Job} job running in the lane
   * @param {RunningJob} running its slot in the lane
   * @returns {Promise<void>}
   */
  async #run (lane, job, running) {
    try {
      const outcome = await lane.pipeline.run({ id: job.id, input: job.input }, {
        logger: await this.#loggerFor(job),
        signal: running.signal,
        from: job.resumeFrom,
        resuming: job.resumeMidStage,
        onChange: ({ status }) => {
          running.record(status)
          return this.#save(job, () => job.recordStep(status))
        }
      })
      await this.#inTurn(() => this.#leave(lane, job, outcome, running))
    } finally {
      // When the run or the vault broke, the job never left: its slot is freed all the same.
      lane.release(job.id)
    }
    await this.pull()
  }

  /**
   * Moves the job on and frees its slot in one turn, so no pause or cancel
   * finds it still in the lane once it has moved on.
   *
   * @param {Lane} lane the lane it went through
   * @param {Job} job
   * @param {Outcome} outcome
   * @param {RunningJob} running
   * @returns {Promise<void>}
   */
  async #leave (lane, job, outcome, running) {
    await this.#moveOn(lane, job, outcome, running.interruption)
    lane.release(job.id)
  }

  /**
   * Sends the job on to the next lane, or ends it.
   *
   * @param {Lane} lane the lane it went through
   * @param {Job} job
   * @param {Outcome} outcome
   * @param {Interruption | null} interruption the pause or cancel it was asked for while it ran
   * @returns {Promise<void>}
   */
  async #moveOn (lane, job, { status, failure, output, resumeFrom, resumeMidStage }, interruption) {
    if (status === 'failed') await this.#save(job, () => job.fail(failure))
    else if (status === 'paused') await this.#save(job, () => job.pause({ input: output, resumeFrom, resumeMidStage }))
    else if (status === 'cancelled') await this.#save(job, () => job.cancel())
    else if (lane.next === null) await this.#save(job, () => job.succeed({ output }))
    else await this.#moveToNextLane(lane, job, output, interruption)
  }

  /**
   * @param {Lane} lane the lane it went through
   * @param {Job} job
   * @param {Record<string, unknown>} output what the lane handed on
   * @param {Interruption | null} interruption the pause or cancel it was asked for while it ran
   * @returns {Promise<void>}
   */
  async #moveToNextLane (lane, job, output, interruption) {
    await this.#save(job, () => job.moveTo(lane.next, { input: output }))
    // Asked after the lane's last stage had started, which cannot be stopped: it stops before the next lane.
    if (interruption !== null) await this.#stopWaiting(job, interruption)
  }

  /**
   * Pauses or cancels the job: at once when it is not running, by stopping its
   * run when it is.
   *
   * @param {string} jobId
   * @param {Interruption} interruption
   * @returns {Promise<void>}
   */
  async #interrupt (jobId, interruption) {
    const running = await this.#inTurn(() => this.#interruptNow(jobId, interruption))
    if (running === null) return

    await running.freed
    // Another request was already stopping it (a cancel while it pauses): this one applies to the job as it was left.
    if (running.interruption !== interruption) return this.#interrupt(jobId, interruption)
  }

  /**
   * @param {string} jobId
   * @param {Interruption} interruption
   * @returns {Promise<RunningJob | null>} the running job asked to stop, whose slot to wait for; null when
   *   the job was not running
   */
  async #interruptNow (jobId, interruption) {
    const lane = this.#lanes.find(lane => lane.runningJob(jobId) !== null)
    if (lane === undefined) {
      await this.#stopWaiting(await Job.find(jobId), interruption)
      return null
    }

    const running = lane.runningJob(jobId)
    try {
      lane.pipeline.validateInterruption(interruption, running.step)
    } catch (error) {
      const logger = await this.#loggerFor(await Job.find(jobId))
      logger.info(`${error.stage}: refused to be ${interruption.status}`, { stage: error.stage })
      throw error
    }
    running.interrupt(interruption)
    return running
  }

  /**
   * Pauses or cancels a job that is not running: a pending job is paused or
   * cancelled, a paused one cancelled; any other is left as it is.
   *
   * @param {Job} job
   * @param {Interruption} interruption
   * @returns {Promise<void>}
   */
  async #stopWaiting (job, interruption) {
    const was = job.status
    const cancelling = interruption instanceof Cancel
    const stops = cancelling ? ['pending', 'paused'] : ['pending']
    if (!stops.includes(was)) return

    await this.#save(job, () => cancelling ? job.cancel() : job.pause())
    const logger = await this.#loggerFor(job)
    logger.info(`${job.lane}: ${interruption.status} while ${was}`)
  }

  /**
   * Saves one of the job's moves, then tells `onJobChange`.
   *
   * @param {Job} job
   * @param {() => Promise<boolean>} move saves the job's change
   * @returns {Promise<void>}
   */
  async #save (job, move) {
    await move()
    try {
      await this.#onJobChange(job)
    } catch (error) {
      // The job is saved: a listener that fails must not stop it, nor the other jobs.
      const logger = await this.#loggerFor(job)
      logger.error(`${job.lane}: the job change could not be heard (${error.name})`)
    }
  }

  /**
   * @param {Job} job
   * @returns {Promise<Logger>} the logger `jobLogger` gives for the job; else the worker's own, with the job's id
   *   and lane in its context
   */
  async #loggerFor (job) {
    const { lane } = job
    try {
      const logger = await this.#jobLogger(job)
      if (logger !== null) return logger
    } catch (error) {
      this.#logger.warn(`${lane}: the job's own logger could not be had (${error.name})`, { jobId: job.id, lane })
    }
    const { store, context } = this.#logger
    return new Logger({ store, context: { ...context, jobId: job.id, lane } })
  }
}
