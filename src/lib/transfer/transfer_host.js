import { BaseFile } from '../files/index.js'
import { Logger, MemoryLogStore } from '../logging/index.js'
import { BaseApi } from '../remarkable_cloud/base_api/base_api.js'
import { ANOTHER_ACCOUNT } from '../remarkable_cloud/web_api/errors.js'
import { Downloader } from './downloader.js'
import { DownloadInterruptedError, TransferError } from './errors.js'
import { HeldFile } from './held_file.js'
import { LOG_CONTEXT } from './log_context.js'

/** @typedef {import('./downloader.js').DownloadProgress} DownloadProgress */
/** @typedef {import('./partial_download.js').PartialDownload} PartialDownload */
/** @typedef {import('./uploader.js').Uploader} Uploader */
/** @typedef {import('./uploader.js').UploadProgress} UploadProgress */
/** @typedef {import('../remarkable_cloud/base_api/account.js').Account} Account */
/** @typedef {import('../link_scraper/document_link.js').DocumentFormat} DocumentFormat */

/**
 * The media type the cloud gets for each format the parse stage finds: the
 * site's own may carry parameters, be missing or be wrong.
 */
const MEDIA_TYPES = Object.freeze({ pdf: 'application/pdf', epub: 'application/epub+zip' })

/** Added to the logs of a page's own host: it names the page's side only (SE-5). */
const PAGE_LOG_CONTEXT = Object.freeze({ context: 'page' })

/**
 * Where file bytes live while a download runs: it fetches a job's file with
 * the Downloader, keeps the `Blob` under the job's id, tells what it is with
 * `BaseFile.from`, sends it to the reMarkable with the Uploader, and drops it
 * when the job releases it. When a download is stopped by its signal, it
 * keeps the bytes fetched so far for the job, so the download can continue
 * from them (`resume`). Only a HeldFile and a BaseFile, what the stages
 * need to know, leave it. The background keeps one for the downloads, in
 * Chrome and Firefox alike; a page makes one of its own, which only reads
 * files, with `instantiate()`. See docs/design/transfer.md, "The transfer
 * host".
 *
 * It takes no decisions: it never picks a folder or a name, never retries and
 * never reads storage. It asks `connect` for the account before every
 * upload, so the upload carries the browser's login cookie; keeping a
 * connection, and checking it is still signed in, is `connect`'s job.
 *
 * The link, the folder path and the name are the user's: they are used,
 * never logged (SE-5).
 *
 * @example
 * const transfers = new TransferHost({ downloader, uploader, connect: () => cloud.checkConnectivity(), logger })
 * const file = await transfers.download('attempt-1', link, { maxBytes, signal, onProgress })
 * // or, after its signal stopped it: transfers.download('attempt-1', link, { resume: true, maxBytes, signal, onProgress })
 * const parsed = await transfers.parse('attempt-1')
 * const documentId = await transfers.upload('attempt-1', { accountId, format: parsed.format, folderPath: '/YoLeo', name: 'Dune', onProgress })
 * await transfers.release('attempt-1')
 */
export class TransferHost {
  /**
   * A host of the page's own, for a manager that runs in the page and only
   * reads a file (Downloads.Preview): it fetches with the page's `fetch`,
   * which has the extension's host access as the background's does, and
   * keeps its logs in memory. It has no uploader: sending is the
   * background's (docs/design/transfer.md, "The transfer host").
   *
   * @example
   * const preview = await Preview.read(link, { transfers: TransferHost.instantiate() })
   *
   * @returns {TransferHost} downloading only
   */
  static instantiate () {
    const logger = new Logger({ store: new MemoryLogStore(), context: PAGE_LOG_CONTEXT })
    return new TransferHost({ downloader: new Downloader({ fetch: globalThis.fetch, logger }), logger })
  }

  /** @type {Downloader} */
  #downloader
  /** @type {Uploader | null} */
  #uploader
  /** @type {((dependencies: { logger: Logger }) => Promise<Account>) | null} */
  #connect
  /** @type {Logger} */
  #logger
  /** @type {Map<string, Blob>} each job's file, by job id */
  #files = new Map()
  /** @type {Map<string, PartialDownload>} what each interrupted download had fetched, by job id */
  #partials = new Map()
  /** @type {Set<string>} the jobs whose download is running */
  #downloading = new Set()

  /**
   * @param {object} dependencies
   * @param {Downloader} dependencies.downloader fetches the files
   * @param {Uploader | null} [dependencies.uploader] sends them to the reMarkable; none for a host that
   *   only reads files, such as a page's (`instantiate`)
   * @param {((dependencies: { logger: Logger }) => Promise<Account>) | null} [dependencies.connect]
   *   gives the account signed in to the browser now, before every upload: a new connection
   *   (`WebApi.connect`), or a kept one checked again (`RemarkableCloudConnection#checkConnectivity`);
   *   none for a host with no uploader
   * @param {Logger} dependencies.logger
   */
  constructor ({ downloader, uploader = null, connect = null, logger }) {
    this.#downloader = downloader
    this.#uploader = uploader
    this.#connect = connect
    this.#logger = logger
  }

  /**
   * Fetches the file at `link` and holds it for the job, until `release`.
   * When `signal` stops it, the bytes fetched so far are kept for the job,
   * until `release` or its next download; with `resume`, that download
   * continues from them (the Downloader fetches the file from the start
   * when the site does not allow continuing), or fetches the file from the
   * start when nothing is kept.
   *
   * @param {string} jobId
   * @param {string} link the file's address; never logged
   * @param {object} [options]
   * @param {boolean} [options.resume] whether to continue from what the job's interrupted download kept
   * @param {number} [options.maxBytes] the largest file accepted, in bytes (no limit unless given)
   * @param {AbortSignal} [options.signal] stops the download when aborted
   * @param {(progress: DownloadProgress) => void} [options.onProgress] called after each chunk read
   * @returns {Promise<HeldFile>} the file held
   * @throws {TransferError} when the job already holds a file or is downloading one; the
   *   Downloader's (NetworkError, SiteRefusedError, FileTooLargeError) otherwise
   * @throws {unknown} `signal.reason`, unchanged, when `signal` is aborted
   */
  async download (jobId, link, { resume = false, maxBytes, signal, onProgress } = {}) {
    this.#validateJobHasNoFile(jobId)

    const from = this.#partialToContinue(jobId, resume)
    this.#downloading.add(jobId)
    try {
      const file = await this.#downloader.download(link, { from, signal, maxBytes, onProgress })
      this.#files.set(jobId, file)
      this.#logger.info(`job ${jobId}: holding ${file.size} bytes (${this.#files.size} files held)`, LOG_CONTEXT)
      return new HeldFile({ jobId, size: file.size, type: file.type })
    } catch (error) {
      if (!(error instanceof DownloadInterruptedError)) throw error

      this.#partials.set(jobId, error.partial)
      this.#logger.info(`job ${jobId}: stopped, keeping ${error.partial.size} bytes`, LOG_CONTEXT)
      throw error.reason
    } finally {
      this.#downloading.delete(jobId)
    }
  }

  /**
   * Takes what the job's interrupted download kept: to continue from when
   * resuming; dropped otherwise, as the download starts again.
   *
   * @param {string} jobId
   * @param {boolean} resume
   * @returns {PartialDownload | null}
   */
  #partialToContinue (jobId, resume) {
    const partial = this.#partials.get(jobId) ?? null
    this.#partials.delete(jobId)
    if (resume && partial === null) this.#logger.info(`job ${jobId}: nothing kept to continue from, fetching from the start`, LOG_CONTEXT)
    return resume ? partial : null
  }

  /**
   * Tells what the job's file is, from its bytes, where they are.
   *
   * @param {string} jobId
   * @returns {Promise<BaseFile>} the kind of file it is (`PdfFile`, `HtmlFile`, …), holding the job's blob
   * @throws {TransferError} when the job holds no file
   */
  async parse (jobId) {
    this.#validateJobHoldsAFile(jobId)
    return BaseFile.from(this.#files.get(jobId))
  }

  /**
   * Sends the job's file to the folder at `folderPath` as a new document
   * named `name`, typed by `format` rather than by the site's `Content-Type`.
   * It asks `connect` for the account signed in to the browser now, then
   * validates that it is the one `accountId` names before sending: with the
   * web API, the file would reach whoever is signed in (#140).
   *
   * @param {string} jobId
   * @param {object} options
   * @param {string} options.accountId the id of the account YoLeo is connected to, which the file must go to
   * @param {DocumentFormat} options.format what the parse stage found the file to be, from its
   *   bytes (`BaseFile#format`), not the link's guess
   * @param {string} options.folderPath where the document goes (`'/YoLeo'`); never logged
   * @param {string} options.name the document's name; never logged
   * @param {(progress: UploadProgress) => void} [options.onProgress] called as the file is sent
   * @returns {Promise<string>} the new document's id
   * @throws {TransferError} when the job holds no file
   * @throws {import('../remarkable_cloud/base_api/errors.js').AccessLostError} with reason
   *   `'another-account'`, sending nothing, when the account `connect` gives is not the one
   *   `accountId` names (`BaseApi.AccessLostError`, the host's)
   * @throws {unknown} what `connect` throws, unchanged, sending nothing
   * @throws {import('../remarkable_cloud/base_api/errors.js').CloudError} the cloud library's
   *   error from the Uploader
   */
  async upload (jobId, { accountId, format, folderPath, name, onProgress }) {
    this.#validateJobHoldsAFile(jobId)
    // The same bytes, not a copy, under the type the cloud accepts; the held Blob keeps the site's.
    const file = new Blob([this.#files.get(jobId)], { type: MEDIA_TYPES[format] })
    const account = await this.#connect({ logger: this.#logger })
    this.#validateIsTheAccount(account, accountId)
    const document = await this.#uploader.upload(file, { account, folderPath, name, onProgress })
    return document.id
  }

  /**
   * Drops the job's file, or what its interrupted download kept.
   *
   * @param {string} jobId
   * @throws {TransferError} when the job holds neither
   */
  release (jobId) {
    this.#validateJobHoldsBytes(jobId)
    this.#files.delete(jobId)
    this.#partials.delete(jobId)
    this.#logger.info(`job ${jobId}: released (${this.#files.size} files held)`, LOG_CONTEXT)
  }

  // A second download would replace the file the job's stages still count on: a bug in the caller.
  #validateJobHasNoFile (jobId) {
    if (!this.#files.has(jobId) && !this.#downloading.has(jobId)) return

    throw new TransferError(`job ${jobId} already has a file`)
  }

  // Parsing, uploading or releasing a file the job never fetched, or already released: a bug in the caller.
  #validateJobHoldsAFile (jobId) {
    if (this.#files.has(jobId)) return

    throw new TransferError(`job ${jobId} holds no file`)
  }

  // Releasing a job that holds nothing, not even part of a file: a bug in the caller.
  #validateJobHoldsBytes (jobId) {
    if (this.#files.has(jobId) || this.#partials.has(jobId)) return

    throw new TransferError(`job ${jobId} holds no file`)
  }

  // The job was queued for another account than the one `connect` gives: that one would get the file. Neither id is logged (SE-5).
  #validateIsTheAccount (account, accountId) {
    if (account.id === accountId) return

    throw new BaseApi.AccessLostError('upload: connected to another account', { reason: ANOTHER_ACCOUNT })
  }
}
