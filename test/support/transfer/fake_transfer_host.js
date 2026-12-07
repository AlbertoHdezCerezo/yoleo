import { ParsedFile } from '../../../src/lib/files/index.js'
import { HeldFile } from '../../../src/lib/transfer/index.js'

/**
 * A transfer host for the stages' specs: `download` reports the progress it
 * was given, then resolves with a HeldFile of the given size and type, or
 * rejects with the given error; `parse` resolves with the given ParsedFile,
 * or rejects with the given error. Every download and parse asked for is kept.
 *
 * @example
 * const transfers = new FakeTransferHost({ progress: [{ done: 8, total: 16 }], size: 16 })
 * await transfers.download('job-1', FILE_LINK, { maxBytes, onProgress })
 * transfers.downloads   // [{ jobId: 'job-1', link: FILE_LINK, maxBytes }]
 *
 * const transfers = new FakeTransferHost({ parsed: new ParsedFile({ format: 'html', supported: false }) })
 * await transfers.parse('job-1')
 * transfers.parses      // ['job-1']
 */
export class FakeTransferHost {
  /** @type {Array<{ jobId: string, link: string, maxBytes: number }>} every download asked for, oldest first */
  downloads = []
  /** @type {string[]} the job of every parse asked for, oldest first */
  parses = []

  /**
   * @param {object} [answer]
   * @param {Array<{ done: number, total: number | null }>} [answer.progress] reported, in order, before it settles
   * @param {number} [answer.size] the held file's size, in bytes
   * @param {string} [answer.type] the held file's media type
   * @param {unknown} [answer.error] what `download` rejects with, after the progress; it resolves unless given
   * @param {ParsedFile} [answer.parsed] what `parse` resolves with; a PDF unless given
   * @param {unknown} [answer.parseError] what `parse` rejects with; it resolves unless given
   */
  constructor ({
    progress = [],
    size = 16,
    type = 'application/pdf',
    error,
    parsed = new ParsedFile({ format: 'pdf', supported: true }),
    parseError
  } = {}) {
    this.progress = progress
    this.size = size
    this.type = type
    this.error = error
    this.parsed = parsed
    this.parseError = parseError
  }

  async download (jobId, link, { maxBytes, onProgress = () => {} } = {}) {
    this.downloads.push({ jobId, link, maxBytes })
    this.progress.forEach((progress) => onProgress(progress))
    if (this.error !== undefined) throw this.error

    return new HeldFile({ jobId, size: this.size, type: this.type })
  }

  async parse (jobId) {
    this.parses.push(jobId)
    if (this.parseError !== undefined) throw this.parseError

    return this.parsed
  }
}
