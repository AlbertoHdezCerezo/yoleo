import { BaseApi } from '../remarkable_cloud/base_api/base_api.js'
import { Sender } from '../messaging/index.js'
import { TransferError } from './errors.js'
import { HeldFile } from './held_file.js'
import { LOG_CONTEXT } from './log_context.js'
import { TransferCommand, TransferProgress, TransferReply } from './transfer_message.js'

/** @typedef {import('../logging/logger.js').Logger} Logger */
/** @typedef {import('./downloader.js').Downloader} Downloader */
/** @typedef {import('./uploader.js').Uploader} Uploader */
/** @typedef {import('../remarkable_cloud/base_api/account.js').Account} Account */

/**
 * Where file bytes live while a download runs, outside the background, which
 * Chrome stops after 30 seconds idle (DL-11): it fetches a job's file with
 * the Downloader, keeps the `Blob` under the job's id, sends it to the
 * reMarkable with the Uploader, and drops it when the job releases it. In
 * Chrome it runs in an offscreen document and takes the background's
 * commands as runtime messages (`listen`); in Firefox the background calls
 * its methods directly. See docs/design/transfer.md, "The transfer host".
 *
 * It takes no decisions: it never picks a folder or a name, never retries and
 * never reads storage. With the web API it connects to the account itself,
 * where the file is, so the upload carries the browser's login cookie.
 *
 * The link, the folder path and the name are the user's: they are used,
 * never logged (SE-5).
 *
 * @example
 * new TransferHost({ runtime: chrome.runtime, downloader, uploader, connect: WebApi.connect, logger }).listen()
 */
export class TransferHost {
  /** @type {object} */
  #runtime
  /** @type {Downloader} */
  #downloader
  /** @type {Uploader} */
  #uploader
  /** @type {(dependencies: { logger: Logger }) => Promise<Account>} */
  #connect
  /** @type {Logger} */
  #logger
  /** @type {Map<string, Blob>} each job's file, by job id */
  #files = new Map()
  /** @type {Map<string, AbortController>} each running download's controller, by job id */
  #downloads = new Map()
  /** @type {Promise<Account> | null} the account, once asked for, while it works */
  #account = null

  /**
   * @param {object} dependencies
   * @param {object} dependencies.runtime the browser's `runtime`: its `id`, `getURL`, `sendMessage` and `onMessage`
   * @param {Downloader} dependencies.downloader fetches the files
   * @param {Uploader} dependencies.uploader sends them to the reMarkable
   * @param {(dependencies: { logger: Logger }) => Promise<Account>} dependencies.connect
   *   connects to the signed-in account (`WebApi.connect`)
   * @param {Logger} dependencies.logger
   */
  constructor ({ runtime, downloader, uploader, connect, logger }) {
    this.#runtime = runtime
    this.#downloader = downloader
    this.#uploader = uploader
    this.#connect = connect
    this.#logger = logger
  }

  /**
   * Fetches the file at `link` and holds it for the job, until `release`.
   *
   * @param {string} jobId
   * @param {string} link the file's address; never logged
   * @param {object} [options]
   * @param {number} [options.maxBytes] the largest file accepted, in bytes (no limit unless given)
   * @param {(progress: TransferProgress) => void} [options.onProgress] called after each chunk read
   * @returns {Promise<HeldFile>} the file held
   * @throws {TransferError} when the job already holds a file or is downloading one;
   *   the Downloader's errors otherwise, and a TransferError when `abort` stopped it
   */
  async download (jobId, link, { maxBytes, onProgress = () => {} } = {}) {
    if (this.#files.has(jobId) || this.#downloads.has(jobId)) throw new TransferError(`job ${jobId} already has a file`)

    const controller = new AbortController()
    this.#downloads.set(jobId, controller)
    try {
      const file = await this.#downloader.download(link, {
        signal: controller.signal,
        maxBytes,
        onProgress: ({ done, total }) => onProgress(new TransferProgress({ jobId, done, total }))
      })
      this.#files.set(jobId, file)
      this.#logger.info(`job ${jobId}: holding ${file.size} bytes (${this.#files.size} files held)`, LOG_CONTEXT)
      return new HeldFile({ jobId, size: file.size, type: file.type })
    } finally {
      this.#downloads.delete(jobId)
    }
  }

  /**
   * Sends the job's file to the folder at `folderPath` as a new document
   * named `name`. It connects to the account the first time, and keeps it.
   *
   * @param {string} jobId
   * @param {object} options
   * @param {string} options.folderPath where the document goes (`'/YoLeo'`); never logged
   * @param {string} options.name the document's name; never logged
   * @param {(progress: TransferProgress) => void} [options.onProgress] called as the file is sent
   * @returns {Promise<string>} the new document's id
   * @throws {TransferError} when the job holds no file
   * @throws {import('../remarkable_cloud/base_api/errors.js').CloudError} the cloud library's
   *   error, from connecting or from the Uploader
   */
  async upload (jobId, { folderPath, name, onProgress = () => {} }) {
    const file = this.#fileOf(jobId)
    const account = await this.#connected()
    try {
      const document = await this.#uploader.upload(file, {
        account,
        folderPath,
        name,
        onProgress: ({ done, total }) => onProgress(new TransferProgress({ jobId, done, total }))
      })
      return document.id
    } catch (error) {
      // The account may be signed out, or another one signed in: the next upload connects again.
      if (error instanceof BaseApi.AccessLostError) this.#account = null
      throw error
    }
  }

  /**
   * Drops the job's file.
   *
   * @param {string} jobId
   * @returns {Promise<void>}
   * @throws {TransferError} when the job holds no file
   */
  async release (jobId) {
    if (!this.#files.delete(jobId)) throw new TransferError(`job ${jobId} holds no file`)
    this.#logger.info(`job ${jobId}: released (${this.#files.size} files held)`, LOG_CONTEXT)
  }

  /**
   * Stops the job's running download, which then rejects. A job with no
   * download running is left as it is: the download may have just ended.
   *
   * @param {string} jobId
   * @returns {Promise<void>}
   */
  async abort (jobId) {
    this.#downloads.get(jobId)?.abort(new TransferError(`job ${jobId}: download stopped when asked`))
  }

  /**
   * Takes the commands YoLeo sends as runtime messages, and answers each:
   * call it once, when the offscreen document starts. Messages that are not
   * transfer commands, or that come from outside YoLeo, are left alone.
   */
  listen () {
    this.#runtime.onMessage.addListener((message, browserSender, sendResponse) => {
      const command = TransferCommand.fromMessage(message)
      if (command === null) return undefined
      if (!new Sender(browserSender, this.#runtime).isYoLeo) {
        this.#logger.warn(`refused ${command.command} for job ${command.jobId}, from outside YoLeo`, LOG_CONTEXT)
        return undefined
      }

      this.#respond(command, sendResponse)
        .catch(error => this.#logger.error(`could not answer ${command.command} for job ${command.jobId}: ${error.name}`, LOG_CONTEXT))
      // Keeps the channel open until sendResponse is called
      return true
    })
  }

  /**
   * @param {TransferCommand} command
   * @param {(reply: object) => void} sendResponse
   */
  async #respond (command, sendResponse) {
    const reply = await this.#replyTo(command)
    sendResponse(reply.toMessage())
  }

  /**
   * @param {TransferCommand} command
   * @returns {Promise<TransferReply>} what the command resolved with, or the error it threw; never rejects
   */
  async #replyTo (command) {
    try {
      return TransferReply.resolved(await command.runOn(this, progress => this.#sendProgress(progress)))
    } catch (error) {
      this.#logger.warn(`job ${command.jobId}: ${command.command} failed with ${error.name}`, LOG_CONTEXT)
      return TransferReply.failed(error)
    }
  }

  /**
   * Sends the progress to the background. Losing one is harmless: the next
   * one, or the reply, follows.
   *
   * @param {TransferProgress} progress
   */
  #sendProgress (progress) {
    this.#runtime.sendMessage(progress.toMessage())
      // Nobody listens: the background stopped, and the reply will not reach it either
      .catch(() => this.#logger.debug(`job ${progress.jobId}: nobody received its progress`, LOG_CONTEXT))
  }

  /**
   * @param {string} jobId
   * @returns {Blob} the job's file
   * @throws {TransferError} when the job holds none: a bug in the caller
   */
  #fileOf (jobId) {
    const file = this.#files.get(jobId)
    if (!file) throw new TransferError(`job ${jobId} holds no file`)
    return file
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
