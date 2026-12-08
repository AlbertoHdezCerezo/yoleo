import { BaseApi } from '../remarkable_cloud/base_api/base_api.js'
import { ANOTHER_ACCOUNT } from '../remarkable_cloud/web_api/errors.js'
import { DownloadInterruptedError, TransferError } from './errors.js'
import { HeldFile } from './held_file.js'
import { LOG_CONTEXT } from './log_context.js'

/** @typedef {import('../logging/logger.js').Logger} Logger */
/** @typedef {import('../files/file_parser.js').FileParser} FileParser */
/** @typedef {import('../files/parsed_file.js').ParsedFile} ParsedFile */
/** @typedef {import('./downloader.js').Downloader} Downloader */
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

/**
 * Where file bytes live while a download runs: it fetches a job's file with
 * the Downloader, keeps the `Blob` under the job's id, tells what it is with
 * the FileParser, sends it to the reMarkable with the Uploader, and drops it
 * when the job releases it. When a download is stopped by its signal, it
 * keeps the bytes fetched so far for the job, so the download can continue
 * from them (`resume`). Only a HeldFile and a ParsedFile, what the stages
 * need to know, leave it. For now it runs in
 * the background itself, in Chrome and Firefox alike; see
 * docs/design/transfer.md, "The transfer host".
 *
 * It takes no decisions: it never picks a folder or a name, never retries and
 * never reads storage. It connects to the account itself, so the upload
 * carries the browser's login cookie.
 *
 * The link, the folder path and the name are the user's: they are used,
 * never logged (SE-5).
 *
 * @example
 * const transfers = new TransferHost({ downloader, parser: new FileParser(), uploader, connect: WebApi.connect, logger })
 * const file = await transfers.download('attempt-1', link, { maxBytes, signal, onProgress })
 * // or, after its signal stopped it: transfers.download('attempt-1', link, { resume: true, maxBytes, signal, onProgress })
 * const parsed = await transfers.parse('attempt-1')
 * const documentId = await transfers.upload('attempt-1', { accountId, format: parsed.format, folderPath: '/YoLeo', name: 'Dune', onProgress })
 * await transfers.release('attempt-1')
 */
export class TransferHost {
  /** @type {Downloader} */
  #downloader
  /** @type {FileParser} */
  #parser
  /** @type {Uploader} */
  #uploader
  /** @type {(dependencies: { logger: Logger }) => Promise<Account>} */
  #connect
  /** @type {Logger} */
  #logger
  /** @type {Map<string, Blob>} each job's file, by job id */
  #files = new Map()
  /** @type {Map<string, PartialDownload>} what each interrupted download had fetched, by job id */
  #partials = new Map()
  /** @type {Set<string>} the jobs whose download is running */
  #downloading = new Set()
  /** @type {Promise<Account> | null} the account, once asked for, while it works */
  #account = null

  /**
   * @param {object} dependencies
   * @param {Downloader} dependencies.downloader fetches the files
   * @param {FileParser} dependencies.parser tells what each file is
   * @param {Uploader} dependencies.uploader sends them to the reMarkable
   * @param {(dependencies: { logger: Logger }) => Promise<Account>} dependencies.connect
   *   connects to the signed-in account (`WebApi.connect`)
   * @param {Logger} dependencies.logger
   */
  constructor ({ downloader, parser, uploader, connect, logger }) {
    this.#downloader = downloader
    this.#parser = parser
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
   * @returns {Promise<ParsedFile>}
   * @throws {TransferError} when the job holds no file
   */
  async parse (jobId) {
    this.#validateJobHoldsAFile(jobId)
    return this.#parser.parse(this.#files.get(jobId))
  }

  /**
   * Sends the job's file to the folder at `folderPath` as a new document
   * named `name`, typed by `format` rather than by the site's `Content-Type`.
   * It connects to the account the first time, and keeps it. Before every
   * upload it validates that the file would reach the account YoLeo is
   * connected to: with the web API, it would reach whoever is signed in to
   * the browser now, so it checks the kept account's connectivity, which
   * reads the signed-in user again, and compares the account with
   * `accountId` (#140).
   *
   * @param {string} jobId
   * @param {object} options
   * @param {string} options.accountId the id of the account YoLeo is connected to, which the file must go to
   * @param {DocumentFormat} options.format what the parse stage found the file to be, from its
   *   bytes (`ParsedFile#format`), not the link's guess
   * @param {string} options.folderPath where the document goes (`'/YoLeo'`); never logged
   * @param {string} options.name the document's name; never logged
   * @param {(progress: UploadProgress) => void} [options.onProgress] called as the file is sent
   * @returns {Promise<string>} the new document's id
   * @throws {TransferError} when the job holds no file
   * @throws {import('../remarkable_cloud/base_api/errors.js').AccessLostError} with reason
   *   `'another-account'`, sending nothing, when the browser is signed in to another account
   *   than the one kept (the API's own error), or the one kept is not the one `accountId`
   *   names (`BaseApi.AccessLostError`, the host's)
   * @throws {import('../remarkable_cloud/base_api/errors.js').CloudError} the cloud library's
   *   error, from connecting, from the connectivity check or from the Uploader
   */
  async upload (jobId, { accountId, format, folderPath, name, onProgress }) {
    this.#validateJobHoldsAFile(jobId)
    // The same bytes, not a copy, under the type the cloud accepts; the held Blob keeps the site's.
    const file = new Blob([this.#files.get(jobId)], { type: MEDIA_TYPES[format] })
    const account = await this.#connected()
    try {
      await account.checkConnectivity()
      this.#validateIsTheAccount(account, accountId)
      const document = await this.#uploader.upload(file, { account, folderPath, name, onProgress })
      return document.id
    } catch (error) {
      // The account may be signed out, or another one signed in: the next upload connects again.
      if (error instanceof BaseApi.AccessLostError) this.#account = null
      throw error
    }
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

  // The host connected while another account was signed in: that one would get the file. Like any
  // lost access, the account is forgotten, so the next upload connects again. Neither id is logged (SE-5).
  #validateIsTheAccount (account, accountId) {
    if (account.id === accountId) return

    throw new BaseApi.AccessLostError('upload: connected to another account', { reason: ANOTHER_ACCOUNT })
  }

  /** @returns {Promise<Account>} the account, connected the first time; a failed connection is tried again next time */
  async #connected () {
    this.#account ??= this.#connect({ logger: this.#logger })
    try {
      return await this.#account
    } catch (error) {
      this.#account = null
      throw error
    }
  }
}
