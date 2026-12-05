/** @typedef {import('./job_failure.js').JobFailure} JobFailure */

/**
 * How a job ended: succeeded, with the final context as its output, or
 * failed, with why. Plain data, frozen once created.
 *
 * @example
 * const outcome = await pipeline.run(job, { logger, onChange })
 * outcome.status  // 'succeeded' | 'failed'
 * outcome.failure // a JobFailure, or null
 */
export class Outcome {
  /**
   * @param {object} attributes
   * @param {'succeeded' | 'failed'} attributes.status
   * @param {JobFailure | null} attributes.failure why the job failed; null when it succeeded
   * @param {Record<string, unknown> | null} attributes.output the final context; null when it failed
   */
  constructor ({ status, failure, output }) {
    /** @type {'succeeded' | 'failed'} */
    this.status = status
    /** @type {JobFailure | null} */
    this.failure = failure
    /** @type {Readonly<Record<string, unknown>> | null} */
    this.output = output === null ? null : Object.freeze({ ...output })

    Object.freeze(this)
  }
}
