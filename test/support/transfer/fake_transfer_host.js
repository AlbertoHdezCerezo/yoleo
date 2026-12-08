import { ParsedFile } from '../../../src/lib/files/index.js'
import { HeldFile } from '../../../src/lib/transfer/index.js'

/**
 * A transfer host for the stages' specs: `download` reports the progress it
 * was given, then resolves with a HeldFile of the given size and type, or
 * rejects with the given error; `parse` resolves with the given ParsedFile,
 * or rejects with the given error; `upload` reports the upload progress it
 * was given, then resolves with the given document id, or rejects with the
 * given error. Every download, parse, upload and release asked for is kept.
 *
 * @example
 * const transfers = new FakeTransferHost({ progress: [{ done: 8, total: 16 }], size: 16 })
 * await transfers.download('job-1', FILE_LINK, { maxBytes, onProgress })
 * transfers.downloads   // [{ jobId: 'job-1', link: FILE_LINK, maxBytes, resume: false, signal: undefined }]
 *
 * const transfers = new FakeTransferHost({ parsed: new ParsedFile({ format: 'html', supported: false }) })
 * await transfers.parse('job-1')
 * transfers.parses      // ['job-1']
 *
 * const transfers = new FakeTransferHost({ uploadProgress: [{ done: 16, total: 16 }], documentId: 'document-1' })
 * await transfers.upload('job-1', { accountId, format: 'pdf', folderPath: '/YoLeo', name: 'Dune', onProgress })
 * transfers.uploads     // [{ jobId: 'job-1', accountId, format: 'pdf', folderPath: '/YoLeo', name: 'Dune' }]
 */
export class FakeTransferHost {
  /** @type {Array<{ jobId: string, link: string, maxBytes: number, resume: boolean, signal?: AbortSignal }>} every download asked for, oldest first */
  downloads = []
  /** @type {string[]} the job of every parse asked for, oldest first */
  parses = []
  /** @type {Array<{ jobId: string, accountId: string, format: string, folderPath: string, name: string }>} every upload asked for, oldest first */
  uploads = []
  /** @type {string[]} the job of every release asked for, oldest first */
  releases = []

  /**
   * @param {object} [answer]
   * @param {Array<{ done: number, total: number | null }>} [answer.progress] reported, in order, before it settles
   * @param {number} [answer.size] the held file's size, in bytes
   * @param {string} [answer.type] the held file's media type
   * @param {unknown} [answer.error] what `download` rejects with, after the progress; it resolves unless given
   * @param {ParsedFile} [answer.parsed] what `parse` resolves with; a PDF unless given
   * @param {unknown} [answer.parseError] what `parse` rejects with; it resolves unless given
   * @param {Array<{ done: number, total: number }>} [answer.uploadProgress] reported, in order, before `upload` settles
   * @param {string} [answer.documentId] what `upload` resolves with
   * @param {unknown} [answer.uploadError] what `upload` rejects with, after the progress; it resolves unless given
   */
  constructor ({
    progress = [],
    size = 16,
    type = 'application/pdf',
    error,
    parsed = new ParsedFile({ format: 'pdf', supported: true }),
    parseError,
    uploadProgress = [],
    documentId = 'document-1',
    uploadError
  } = {}) {
    this.progress = progress
    this.size = size
    this.type = type
    this.error = error
    this.parsed = parsed
    this.parseError = parseError
    this.uploadProgress = uploadProgress
    this.documentId = documentId
    this.uploadError = uploadError
  }

  async download (jobId, link, { resume = false, maxBytes, signal, onProgress = () => {} } = {}) {
    this.downloads.push({ jobId, link, maxBytes, resume, signal })
    this.progress.forEach((progress) => onProgress(progress))
    if (this.error !== undefined) throw this.error

    return new HeldFile({ jobId, size: this.size, type: this.type })
  }

  async parse (jobId) {
    this.parses.push(jobId)
    if (this.parseError !== undefined) throw this.parseError

    return this.parsed
  }

  async upload (jobId, { accountId, format, folderPath, name, onProgress = () => {} }) {
    this.uploads.push({ jobId, accountId, format, folderPath, name })
    this.uploadProgress.forEach((progress) => onProgress(progress))
    if (this.uploadError !== undefined) throw this.uploadError

    return this.documentId
  }

  release (jobId) {
    this.releases.push(jobId)
  }
}
