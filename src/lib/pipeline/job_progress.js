/**
 * Progress of a job within one of its stages, given to `onProgress`: the
 * job, the stage, the fraction done and, when the stage counts something
 * (bytes, pages), how many of how many. Plain data, frozen once created.
 *
 * @example
 * new JobProgress({ jobId: 'attempt-1', stage: 'fetch', fraction: 0.5, done: 5242880, total: 10485760 })
 */
export class JobProgress {
  /**
   * @param {object} attributes
   * @param {string} attributes.jobId
   * @param {string} attributes.stage the name of the stage reporting it
   * @param {number} attributes.fraction from 0 to 1
   * @param {number} [attributes.done]
   * @param {number} [attributes.total]
   */
  constructor ({ jobId, stage, fraction, done, total }) {
    /** @type {string} */
    this.jobId = jobId
    /** @type {string} */
    this.stage = stage
    /** @type {number} */
    this.fraction = fraction
    /** @type {number | undefined} */
    this.done = done
    /** @type {number | undefined} */
    this.total = total

    Object.freeze(this)
  }
}
