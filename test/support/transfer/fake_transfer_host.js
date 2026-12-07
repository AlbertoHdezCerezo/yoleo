import { HeldFile } from '../../../src/lib/transfer/index.js'

/**
 * A transfer host for the stages' specs: `download` reports the progress it
 * was given, then resolves with a HeldFile of the given size and type, or
 * rejects with the given error. Every download asked for is kept.
 *
 * @example
 * const transfers = new FakeTransferHost({ progress: [{ done: 8, total: 16 }], size: 16 })
 * await transfers.download('job-1', FILE_LINK, { maxBytes, onProgress })
 * transfers.downloads   // [{ jobId: 'job-1', link: FILE_LINK, maxBytes }]
 */
export class FakeTransferHost {
  /** @type {Array<{ jobId: string, link: string, maxBytes: number }>} every download asked for, oldest first */
  downloads = []

  /**
   * @param {object} [answer]
   * @param {Array<{ done: number, total: number | null }>} [answer.progress] reported, in order, before it settles
   * @param {number} [answer.size] the held file's size, in bytes
   * @param {string} [answer.type] the held file's media type
   * @param {unknown} [answer.error] what it rejects with, after the progress; it resolves unless given
   */
  constructor ({ progress = [], size = 16, type = 'application/pdf', error } = {}) {
    this.progress = progress
    this.size = size
    this.type = type
    this.error = error
  }

  async download (jobId, link, { maxBytes, onProgress = () => {} } = {}) {
    this.downloads.push({ jobId, link, maxBytes })
    this.progress.forEach((progress) => onProgress(progress))
    if (this.error !== undefined) throw this.error

    return new HeldFile({ jobId, size: this.size, type: this.type })
  }
}
