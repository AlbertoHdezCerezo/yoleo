import { Sender } from '../messaging/index.js'
import { TransferError } from './errors.js'
import { HeldFile } from './held_file.js'
import { LOG_CONTEXT } from './log_context.js'
import { OffscreenDocument } from './offscreen_document.js'
import { TransferCommand, TransferProgress, TransferReply } from './transfer_message.js'

/** @typedef {import('../logging/logger.js').Logger} Logger */
/** @typedef {import('./transfer_host.js').TransferHost} TransferHost */

/**
 * The background's side of the transfer host: it has the host fetch a job's
 * file, send it to the reMarkable and drop it, and gives back what the stages
 * need, as promises; the file's bytes never reach the background. In Chrome
 * the host runs in an offscreen document, opened on demand, and the calls
 * cross as runtime messages; in Firefox the client is given the host itself.
 * Errors come back as the classes the host threw, with their fields, so the
 * stages handle them as if the work ran here. See docs/design/transfer.md,
 * "The transfer host".
 *
 * @example
 * const transfers = new TransferClient({ runtime: chrome.runtime, offscreen: chrome.offscreen, logger })
 * // Firefox: new TransferClient({ host, logger })
 * const file = await transfers.download('attempt-1', link, { maxBytes, signal, onProgress })
 * const documentId = await transfers.upload('attempt-1', { folderPath: '/YoLeo', name: 'Dune', onProgress })
 * await transfers.release('attempt-1')
 */
export class TransferClient {
  /** @type {TransferHost | RemoteHost} */
  #host
  /** @type {Logger} */
  #logger

  /**
   * @param {object} dependencies
   * @param {object} [dependencies.runtime] Chrome's `runtime`, to reach the host in the offscreen document
   * @param {object} [dependencies.offscreen] Chrome's `offscreen`, to open and close that document
   * @param {TransferHost} [dependencies.host] the host itself, when it runs in the same context (Firefox's event page)
   * @param {Logger} dependencies.logger
   */
  constructor ({ runtime, offscreen, host, logger }) {
    this.#host = host ?? new RemoteHost({ runtime, offscreen, logger })
    this.#logger = logger
  }

  /**
   * Has the host fetch the file at `link` and hold it for the job.
   *
   * @param {string} jobId
   * @param {string} link the file's address; never logged
   * @param {object} [options]
   * @param {number} [options.maxBytes] the largest file accepted, in bytes (no limit unless given)
   * @param {AbortSignal} [options.signal] stops the download when aborted
   * @param {(progress: TransferProgress) => void} [options.onProgress] called as the file is read
   * @returns {Promise<HeldFile>} the file the host holds
   * @throws {import('./errors.js').TransferError} the Downloader's errors, or a
   *   TransferError when the job already has a file or the host did not answer
   * @throws {unknown} `signal.reason`, unchanged, when `signal` is aborted
   */
  async download (jobId, link, { maxBytes, signal, onProgress } = {}) {
    signal?.throwIfAborted()

    const abort = () => this.#host.abort(jobId)
      .catch(error => this.#logger.warn(`job ${jobId}: could not stop the download (${error.name})`, LOG_CONTEXT))
    signal?.addEventListener('abort', abort, { once: true })
    try {
      return await this.#host.download(jobId, link, { maxBytes, onProgress })
    } catch (error) {
      if (signal?.aborted) throw signal.reason
      throw error
    } finally {
      signal?.removeEventListener('abort', abort)
    }
  }

  /**
   * Has the host send the job's file to the folder at `folderPath`, as a new
   * document named `name`.
   *
   * @param {string} jobId
   * @param {object} options
   * @param {string} options.folderPath where the document goes (`'/YoLeo'`); never logged
   * @param {string} options.name the document's name; never logged
   * @param {(progress: TransferProgress) => void} [options.onProgress] called as the file is sent
   * @returns {Promise<string>} the new document's id
   * @throws {import('./errors.js').TransferError} when the job holds no file or the host did not answer
   * @throws {import('../remarkable_cloud/base_api/errors.js').CloudError} the cloud's error
   */
  upload (jobId, { folderPath, name, onProgress }) {
    return this.#host.upload(jobId, { folderPath, name, onProgress })
  }

  /**
   * Has the host drop the job's file.
   *
   * @param {string} jobId
   * @returns {Promise<void>}
   * @throws {import('./errors.js').TransferError} when the job holds no file or the host did not answer
   */
  release (jobId) {
    return this.#host.release(jobId)
  }
}

/**
 * The transfer host as Chrome's background reaches it: in the offscreen
 * document, through runtime messages. It has the methods of TransferHost,
 * opening the document before each command and letting it close when idle.
 */
class RemoteHost {
  /** @type {object} */
  #runtime
  /** @type {OffscreenDocument} */
  #document
  /** @type {Logger} */
  #logger

  /**
   * @param {object} dependencies
   * @param {object} dependencies.runtime
   * @param {object} dependencies.offscreen
   * @param {Logger} dependencies.logger
   */
  constructor ({ runtime, offscreen, logger }) {
    this.#runtime = runtime
    this.#document = new OffscreenDocument({ offscreen, runtime, logger })
    this.#logger = logger
  }

  /**
   * @param {string} jobId
   * @param {string} link
   * @param {{ maxBytes?: number, onProgress?: (progress: TransferProgress) => void }} options
   * @returns {Promise<HeldFile>}
   */
  async download (jobId, link, { maxBytes, onProgress }) {
    const file = new HeldFile(await this.#send(TransferCommand.download(jobId, link, { maxBytes }), onProgress))
    this.#document.hold(jobId)
    return file
  }

  /**
   * @param {string} jobId
   * @param {{ folderPath: string, name: string, onProgress?: (progress: TransferProgress) => void }} options
   * @returns {Promise<string>}
   */
  upload (jobId, { folderPath, name, onProgress }) {
    return this.#send(TransferCommand.upload(jobId, { folderPath, name }), onProgress)
  }

  /**
   * @param {string} jobId
   * @returns {Promise<void>}
   */
  async release (jobId) {
    try {
      await this.#send(TransferCommand.release(jobId))
    } finally {
      this.#document.release(jobId)
    }
  }

  /**
   * @param {string} jobId
   * @returns {Promise<void>}
   */
  async abort (jobId) {
    await this.#send(TransferCommand.abort(jobId))
  }

  /**
   * Sends the command to the host, in its open document, passing on the
   * job's progress until the reply comes.
   *
   * @param {TransferCommand} command
   * @param {(progress: TransferProgress) => void} [onProgress]
   * @returns {Promise<unknown>} what the host's method resolved with
   */
  async #send (command, onProgress = () => {}) {
    const listener = (message, browserSender) => {
      const progress = TransferProgress.fromMessage(message, command.jobId)
      if (progress && new Sender(browserSender, this.#runtime).isYoLeo) onProgress(progress)
    }
    this.#runtime.onMessage.addListener(listener)
    try {
      return await this.#document.use(() => this.#answerTo(command))
    } finally {
      this.#runtime.onMessage.removeListener(listener)
    }
  }

  /**
   * @param {TransferCommand} command
   * @returns {Promise<unknown>} the reply's value
   * @throws {Error} the error the host threw, built again; a TransferError when no reply came
   */
  async #answerTo (command) {
    const reply = TransferReply.fromMessage(await this.#messageAnswering(command))
    if (reply === null) {
      this.#logger.warn(`job ${command.jobId}: the transfer host did not answer ${command.command}`, LOG_CONTEXT)
      throw new TransferError(`job ${command.jobId}: the transfer host did not answer ${command.command}`)
    }
    return reply.unwrap()
  }

  /**
   * @param {TransferCommand} command
   * @returns {Promise<unknown>} what came back; `undefined` when nothing did
   */
  async #messageAnswering (command) {
    try {
      return await this.#runtime.sendMessage(command.toMessage())
    } catch {
      // The browser closed the channel: the document closed or failed before it answered
      return undefined
    }
  }
}
