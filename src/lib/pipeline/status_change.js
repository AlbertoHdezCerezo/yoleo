/** @typedef {import('./job_failure.js').JobFailure} JobFailure */

/**
 * A change of a job's status, given to `onChange`: the job, its new status,
 * the last visible label, when it changed and, once failed, why. Plain data,
 * frozen once created, so the caller can store it as is.
 *
 * @example
 * new StatusChange({ jobId: 'attempt-1', status: 'running:check', label: 'Checking the document', at: '2026-12-05T10:00:00.000Z', failure: null })
 */
export class StatusChange {
  /**
   * @param {object} attributes
   * @param {string} attributes.jobId
   * @param {string} attributes.status `running:<stage>`, `succeeded` or `failed`
   * @param {string | null} attributes.label the last visible label; null until a stage with a label runs
   * @param {string} attributes.at when the status changed, as an ISO time
   * @param {JobFailure | null} attributes.failure why the job failed; null until it does
   */
  constructor ({ jobId, status, label, at, failure }) {
    /** @type {string} */
    this.jobId = jobId
    /** @type {string} */
    this.status = status
    /** @type {string | null} */
    this.label = label
    /** @type {string} */
    this.at = at
    /** @type {JobFailure | null} */
    this.failure = failure

    Object.freeze(this)
  }
}
