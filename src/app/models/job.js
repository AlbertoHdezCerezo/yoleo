import { BaseModel } from '../../lib/models/index.js'

/** @typedef {import('../../lib/pipeline/job_failure.js').JobFailure} JobFailure */

const PENDING = 'pending'
const RUNNING = 'running'
const SUCCEEDED = 'succeeded'
const FAILED = 'failed'
const PAUSED = 'paused'
const CANCELLED = 'cancelled'

/** The kinds of work a job can be; each comes with its own lanes. */
export const JobType = Object.freeze({
  // Sends a document to the reMarkable: the fetch lane, then the send lane.
  DOWNLOAD: 'download'
})

// Without a priority, every job weighs the same and waits its turn.
const DEFAULT_PRIORITY = 0

/**
 * One piece of work YoLeo does in the background, such as a download: its
 * kind, the lane it waits in or runs in, how it is doing there, and what its
 * next lane receives. The background worker moves it from lane to lane; it is
 * kept in the vault, so every step is recorded (DA-2) and nothing waiting is
 * lost when the background stops. See docs/design/models.md#job.
 *
 * Its input may hold a link or a document name: never logged (SE-5).
 *
 * @example
 * const job = new Job({ type: 'download', lane: 'fetch', input: { link }, queuedAt: now.toISOString() })
 * await job.save()          // pending in the fetch lane
 * await job.start()         // running
 * await job.pause({ input: output, resumeFrom: 'fetch', resumeMidStage: true })
 * await job.resume()        // pending again, in its place
 * await job.moveTo('send', { input: output })
 * await job.succeed({ output })
 */
export class Job extends BaseModel {
  static {
    this.storedIn('jobs')
    // What kind of work it is ('download'); other kinds come with their own lanes.
    this.attribute('type', String, { required: true })
    // The name of the lane it waits in, or runs in.
    this.attribute('lane', String, { required: true })
    this.attribute('status', String, { in: [PENDING, RUNNING, SUCCEEDED, FAILED, PAUSED, CANCELLED], default: PENDING })
    // Higher goes first; jobs of the same priority go in the order they were queued.
    this.attribute('priority', Number, { default: DEFAULT_PRIORITY })
    // What the first stage of its lane receives.
    this.attribute('input', Object)
    // What its last lane handed on, once it succeeded (the sent document's id); empty until then.
    this.attribute('output', Object)
    // The last status its lane's pipeline reported ('running:fetch'); null between lanes.
    this.attribute('step', String)
    // Why it failed: the stage, the reason, whether a retry may help, and technical details; empty until then.
    this.attribute('failure', Object)
    // ISO 8601; with the priority, decides its turn.
    this.attribute('queuedAt', String, { required: true })
    // The stage of its lane to resume in; null to start the lane from its beginning.
    this.attribute('resumeFrom', String)
    // Whether it was paused in the middle of that stage, which then continues.
    this.attribute('resumeMidStage', Boolean, { default: false })
  }

  /**
   * @param {'pending' | 'running' | 'succeeded' | 'failed' | 'paused' | 'cancelled'} status
   * @returns {Promise<Job[]>} every job with that status, in no particular order
   */
  static async findByStatus (status) {
    return Job.search({ status })
  }

  /**
   * Records that its lane started running it.
   *
   * @returns {Promise<boolean>} whether it was valid and saved
   */
  async start () {
    this.status = RUNNING
    return this.save()
  }

  /**
   * Records the last status its lane's pipeline reported.
   *
   * @param {string} step a pipeline status (`'running:fetch'`)
   * @returns {Promise<boolean>} whether it was valid and saved
   */
  async recordStep (step) {
    this.step = step
    return this.save()
  }

  /**
   * Records that it was paused: it leaves the line, keeping its lane and its
   * place. Paused while running, it records where to resume and what the
   * stages before handed on; paused while pending, it keeps what it had.
   *
   * @param {object} [where]
   * @param {Record<string, unknown>} [where.input] what the stage to resume in receives
   * @param {string | null} [where.resumeFrom] the stage to resume in
   * @param {boolean} [where.resumeMidStage] whether it stopped in the middle of that stage
   * @returns {Promise<boolean>} whether it was valid and saved
   */
  async pause ({ input = this.input, resumeFrom = this.resumeFrom, resumeMidStage = this.resumeMidStage } = {}) {
    this.status = PAUSED
    this.input = input
    this.resumeFrom = resumeFrom
    this.resumeMidStage = resumeMidStage
    return this.save()
  }

  /**
   * Puts it back in line in its lane. Its priority and when it was queued are
   * unchanged, so it keeps its place.
   *
   * @returns {Promise<boolean>} whether it was valid and saved
   */
  async resume () {
    this.status = PENDING
    return this.save()
  }

  /**
   * Records that it was cancelled: it ends.
   *
   * @returns {Promise<boolean>} whether it was valid and saved
   */
  async cancel () {
    this.status = CANCELLED
    return this.save()
  }

  /**
   * Puts it in line in the next lane, which receives `input`, from its first
   * stage.
   *
   * @param {string} lane the next lane's name
   * @param {object} options
   * @param {Record<string, unknown>} options.input what the previous lane's pipeline handed on
   * @returns {Promise<boolean>} whether it was valid and saved
   */
  async moveTo (lane, { input }) {
    this.lane = lane
    this.input = input
    this.status = PENDING
    this.step = null
    this.resumeFrom = null
    this.resumeMidStage = false
    return this.save()
  }

  /**
   * Records that its last lane succeeded, and what it handed on.
   *
   * @param {object} options
   * @param {Record<string, unknown>} options.output what the last lane's pipeline handed on
   * @returns {Promise<boolean>} whether it was valid and saved
   */
  async succeed ({ output }) {
    this.status = SUCCEEDED
    this.output = output
    return this.save()
  }

  /**
   * Records that a stage failed it, and why.
   *
   * @param {JobFailure} failure
   * @returns {Promise<boolean>} whether it was valid and saved
   */
  async fail (failure) {
    this.status = FAILED
    // A JobFailure is a class instance; the vault keeps plain objects.
    this.failure = { ...failure }
    return this.save()
  }
}
