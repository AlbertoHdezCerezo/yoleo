/**
 * A file the transfer host holds for a job: what the background's stages
 * need to know about it. The bytes themselves stay in the host until the job
 * releases them; only this crosses to the background.
 *
 * Its fields are plain, so it crosses the browser's messaging as it is and is
 * built again from what arrives.
 *
 * @example
 * const file = await transfers.download('attempt-1', link, { maxBytes })
 * file.size   // 1048576
 * file.type   // 'application/pdf'
 */
export class HeldFile {
  /**
   * @param {object} fields
   * @param {string} fields.jobId the job holding it
   * @param {number} fields.size its size, in bytes
   * @param {string} fields.type its media type, from the site's `Content-Type`; `''` when the site sent none
   */
  constructor ({ jobId, size, type }) {
    /** @type {string} the job holding it */
    this.jobId = jobId
    /** @type {number} its size, in bytes */
    this.size = size
    /** @type {string} its media type; `''` when the site sent none */
    this.type = type
  }
}
