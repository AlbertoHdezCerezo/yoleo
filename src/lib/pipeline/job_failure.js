import { INTERNAL_REASON } from './definition.js'
import { StageFailure } from './errors.js'

/**
 * Why a job failed: the stage, the reason (one the stage declared, or
 * `'INTERNAL'`), whether a retry may help and technical details for the log.
 * Plain data, frozen once created, so the caller can store it as is.
 *
 * @example
 * JobFailure.fromError('check', new CheckStage().failure('TOO_LARGE', { size: 12582912, limit: 10485760 }))
 * // → JobFailure { stage: 'check', reason: 'TOO_LARGE', retryable: true, details: { size, limit } }
 */
export class JobFailure {
  /**
   * @param {object} attributes
   * @param {string} attributes.stage the name of the stage that failed
   * @param {string} attributes.reason one the stage declared, or `'INTERNAL'`
   * @param {boolean} attributes.retryable whether a retry may help
   * @param {Record<string, unknown>} attributes.details technical details for the log; never a
   *   token, a link or a name (SE-5)
   */
  constructor ({ stage, reason, retryable, details }) {
    /** @type {string} */
    this.stage = stage
    /** @type {string} */
    this.reason = reason
    /** @type {boolean} */
    this.retryable = retryable
    /** @type {Readonly<Record<string, unknown>>} */
    this.details = Object.freeze({ ...details })

    Object.freeze(this)
  }

  /**
   * The failure of a stage that threw: the reason it declared, when it threw
   * `this.failure(…)`, or `'INTERNAL'`, not retryable, for anything else (a
   * bug, an unexpected exception), with only the error's name: its message
   * may hold a link or a name (SE-5).
   *
   * @param {string} stage the name of the stage that threw
   * @param {unknown} error what it threw
   * @returns {JobFailure}
   */
  static fromError (stage, error) {
    if (error instanceof StageFailure) {
      return new JobFailure({ stage, reason: error.reason, retryable: error.retryable, details: error.details })
    }
    // A stage may throw something that is not an Error (a string, null): it has no name to keep.
    return new JobFailure({ stage, reason: INTERNAL_REASON, retryable: false, details: { error: error?.name ?? null } })
  }
}
