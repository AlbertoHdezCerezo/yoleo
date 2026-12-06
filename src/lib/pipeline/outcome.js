/** @typedef {import('./job_failure.js').JobFailure} JobFailure */

/**
 * How a job's run ended: succeeded, with the final context as its output;
 * failed, with why; paused, with where to resume and the context so far; or
 * cancelled. Plain data, frozen once created.
 *
 * @example
 * const outcome = await pipeline.run(job, { logger, onChange, signal })
 * outcome.status     // 'succeeded' | 'failed' | 'paused' | 'cancelled'
 * outcome.failure    // a JobFailure, or null
 * outcome.resumeFrom // once paused, the stage to resume in ('fetch')
 */
export class Outcome {
  /**
   * @param {object} attributes
   * @param {'succeeded' | 'failed' | 'paused' | 'cancelled'} attributes.status
   * @param {JobFailure | null} attributes.failure why the job failed; null otherwise
   * @param {Record<string, unknown> | null} attributes.output the final context, or once paused the
   *   context from the stages before the one to resume in; null when it failed or was cancelled
   * @param {string | null} [attributes.resumeFrom] once paused, the stage to resume in; null otherwise
   * @param {boolean} [attributes.resumeMidStage] once paused, whether it stopped in the middle of that stage
   */
  constructor ({ status, failure, output, resumeFrom = null, resumeMidStage = false }) {
    /** @type {'succeeded' | 'failed' | 'paused' | 'cancelled'} */
    this.status = status
    /** @type {JobFailure | null} */
    this.failure = failure
    /** @type {Readonly<Record<string, unknown>> | null} */
    this.output = output === null ? null : Object.freeze({ ...output })
    /** @type {string | null} */
    this.resumeFrom = resumeFrom
    /** @type {boolean} */
    this.resumeMidStage = resumeMidStage

    Object.freeze(this)
  }
}
