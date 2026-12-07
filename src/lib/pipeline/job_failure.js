import { INTERNAL_REASON } from './definition.js'
import { StageFailure } from './errors.js'

/**
 * Why a job failed: the stage, the reason (one the stage declared, or
 * `'INTERNAL'`), whether a retry may help, whether the pipeline retries it
 * on its own, how many times it did, and technical details for the log.
 * Plain data, frozen once created, so the caller can store it as is.
 *
 * @example
 * JobFailure.fromError('check', new CheckStage().failure('TOO_LARGE', { size: 12582912, limit: 10485760 }), 0)
 * // → JobFailure { stage: 'check', reason: 'TOO_LARGE', retryable: true, transient: false, retries: 0, details: { size, limit } }
 */
export class JobFailure {
  /**
   * @param {object} attributes
   * @param {string} attributes.stage the name of the stage that failed
   * @param {string} attributes.reason one the stage declared, or `'INTERNAL'`
   * @param {boolean} attributes.retryable whether a retry may help
   * @param {boolean} attributes.transient whether it may pass within seconds, so the pipeline retries
   *   the stage on its own
   * @param {number} attributes.retries how many times the pipeline retried the stage on its own before
   *   this failure
   * @param {Record<string, unknown>} attributes.details technical details for the log; never a
   *   token, a link or a name (SE-5)
   */
  constructor ({ stage, reason, retryable, transient, retries, details }) {
    /** @type {string} */
    this.stage = stage
    /** @type {string} */
    this.reason = reason
    /** @type {boolean} */
    this.retryable = retryable
    /** @type {boolean} */
    this.transient = transient
    /** @type {number} */
    this.retries = retries
    /** @type {Readonly<Record<string, unknown>>} */
    this.details = Object.freeze({ ...details })

    Object.freeze(this)
  }

  /**
   * The failure of a stage that threw: the reason it declared, when it threw
   * `this.failure(…)`, or `'INTERNAL'`, neither retryable nor transient, for
   * anything else (a bug, an unexpected exception), with only the error's
   * name: its message may hold a link or a name (SE-5).
   *
   * @param {string} stage the name of the stage that threw
   * @param {unknown} error what it threw
   * @param {number} retries how many times the pipeline had retried the stage on its own
   * @returns {JobFailure}
   */
  static fromError (stage, error, retries) {
    if (error instanceof StageFailure) {
      const { reason, retryable, transient, details } = error
      return new JobFailure({ stage, reason, retryable, transient, retries, details })
    }
    // A stage may throw something that is not an Error (a string, null): it has no name to keep.
    return new JobFailure({ stage, reason: INTERNAL_REASON, retryable: false, transient: false, retries, details: { error: error?.name ?? null } })
  }
}
