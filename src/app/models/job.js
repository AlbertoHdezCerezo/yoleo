import { BaseModel } from '../../lib/model/index.js'

/** @typedef {import('../../lib/pipeline/job_failure.js').JobFailure} JobFailure */

const PENDING = 'pending'
const RUNNING = 'running'
const SUCCEEDED = 'succeeded'
const FAILED = 'failed'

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
 * await job.moveTo('send', { input: output })
 * await job.succeed()
 */
export class Job extends BaseModel {
  static {
    this.storedIn('jobs')
    // What kind of work it is ('download'); other kinds come with their own lanes.
    this.attribute('type', String, { required: true })
    // The name of the lane it waits in, or runs in.
    this.attribute('lane', String, { required: true })
    this.attribute('status', String, { in: [PENDING, RUNNING, SUCCEEDED, FAILED], default: PENDING })
    // Higher goes first; jobs of the same priority go in the order they were queued.
    this.attribute('priority', Number, { default: DEFAULT_PRIORITY })
    // What the first stage of its lane receives.
    this.attribute('input', Object)
    // The last status its lane's pipeline reported ('running:fetch'); null between lanes.
    this.attribute('step', String)
    // Why it failed: the stage, the reason, whether a retry may help, and technical details; empty until then.
    this.attribute('failure', Object)
    // ISO 8601; with the priority, decides its turn.
    this.attribute('queuedAt', String, { required: true })
  }

  /**
   * @param {'pending' | 'running' | 'succeeded' | 'failed'} status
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
   * Puts it in line in the next lane, which receives `input`.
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
    return this.save()
  }

  /**
   * Records that its last lane succeeded.
   *
   * @returns {Promise<boolean>} whether it was valid and saved
   */
  async succeed () {
    this.status = SUCCEEDED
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
