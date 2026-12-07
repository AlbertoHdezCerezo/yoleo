import { FileTooLargeError, NetworkError, SiteRefusedError, TransferError } from './errors.js'
import {
  NetworkError as CloudNetworkError,
  AccessLostError,
  ProtocolError,
  CloudRejectedError,
  FileTooLargeError as CloudFileTooLargeError,
  DocumentGoneError
} from '../remarkable_cloud/web_api/errors.js'

/** @typedef {import('./transfer_host.js').TransferHost} TransferHost */

/**
 * What `kind` every transfer message carries, so the pages' and the
 * background's event listeners leave them alone.
 */
const TRANSFER_KIND = 'transfer'

/**
 * Each command the host takes, and how it runs on a host: the same calls the
 * Firefox background makes directly.
 *
 * @type {Record<string, (host: TransferHost, command: TransferCommand, onProgress: (progress: TransferProgress) => void) => Promise<unknown>>}
 */
const RUNS = Object.freeze({
  download: (host, { jobId, link, maxBytes }, onProgress) => host.download(jobId, link, { maxBytes, onProgress }),
  upload: (host, { jobId, folderPath, name }, onProgress) => host.upload(jobId, { folderPath, name, onProgress }),
  release: (host, { jobId }) => host.release(jobId),
  abort: (host, { jobId }) => host.abort(jobId)
})

/**
 * The errors that cross from the host to the background as themselves, by
 * name: the transfer library's and the web API's. Anything else is a bug in
 * the host and crosses as a TransferError.
 *
 * @type {Map<string, typeof Error>}
 */
const ERRORS_BY_NAME = new Map([
  TransferError,
  NetworkError,
  SiteRefusedError,
  FileTooLargeError,
  CloudNetworkError,
  AccessLostError,
  ProtocolError,
  CloudRejectedError,
  CloudFileTooLargeError,
  DocumentGoneError
].map(ErrorClass => [ErrorClass.prototype.name, ErrorClass]))

/**
 * A command from the background to the transfer host, for a job: `download`
 * (with the link and the size limit), `upload` (with the folder path and the
 * name), `release` or `abort`. The link, the folder path and the name are the
 * user's: they travel in the command only, never in a log (SE-5).
 *
 * @example
 * const command = TransferCommand.download('attempt-1', link, { maxBytes })
 * await runtime.sendMessage(command.toMessage())
 * // in the host
 * const received = TransferCommand.fromMessage(message)
 * await received.runOn(host, onProgress)
 */
export class TransferCommand {
  /**
   * @param {object} fields
   * @param {string} fields.command `'download'`, `'upload'`, `'release'` or `'abort'`
   * @param {string} fields.jobId the job it is for
   * @param {string} [fields.link] the file's address, for `download`
   * @param {number} [fields.maxBytes] the largest file accepted, for `download`
   * @param {string} [fields.folderPath] where the document goes, for `upload`
   * @param {string} [fields.name] the document's name, for `upload`
   */
  constructor ({ command, jobId, link, maxBytes, folderPath, name }) {
    /** @type {string} */
    this.command = command
    /** @type {string} */
    this.jobId = jobId
    /** @type {string | undefined} never logged */
    this.link = link
    /** @type {number | undefined} */
    this.maxBytes = maxBytes
    /** @type {string | undefined} never logged */
    this.folderPath = folderPath
    /** @type {string | undefined} never logged */
    this.name = name
  }

  /**
   * @param {string} jobId
   * @param {string} link
   * @param {{ maxBytes?: number }} [options]
   * @returns {TransferCommand}
   */
  static download (jobId, link, { maxBytes } = {}) {
    return new TransferCommand({ command: 'download', jobId, link, maxBytes })
  }

  /**
   * @param {string} jobId
   * @param {{ folderPath: string, name: string }} options
   * @returns {TransferCommand}
   */
  static upload (jobId, { folderPath, name }) {
    return new TransferCommand({ command: 'upload', jobId, folderPath, name })
  }

  /**
   * @param {string} jobId
   * @returns {TransferCommand}
   */
  static release (jobId) {
    return new TransferCommand({ command: 'release', jobId })
  }

  /**
   * @param {string} jobId
   * @returns {TransferCommand}
   */
  static abort (jobId) {
    return new TransferCommand({ command: 'abort', jobId })
  }

  /**
   * @param {unknown} message what arrived
   * @returns {TransferCommand | null} the command it carries; `null` when it is none
   */
  static fromMessage (message) {
    if (message?.kind !== TRANSFER_KIND || !Object.hasOwn(RUNS, message.command)) return null

    // Chrome's messaging is JSON: a limit of Infinity arrives as null, which means no limit too.
    const { command, jobId, link, maxBytes, folderPath, name } = message
    return new TransferCommand({ command, jobId, link, maxBytes: maxBytes ?? undefined, folderPath, name })
  }

  /** @returns {object} the command as it crosses the browser */
  toMessage () {
    const { command, jobId, link, maxBytes, folderPath, name } = this
    return { kind: TRANSFER_KIND, command, jobId, link, maxBytes, folderPath, name }
  }

  /**
   * Runs the command on `host`.
   *
   * @param {TransferHost} host
   * @param {(progress: TransferProgress) => void} onProgress called as a download or upload goes
   * @returns {Promise<unknown>} what the host's method resolves with
   */
  runOn (host, onProgress) {
    return RUNS[this.command](host, this, onProgress)
  }
}

/**
 * How far a job's download or upload has got, in bytes: what `onProgress`
 * receives, in the host and in the background alike. The host sends it to
 * the background as it goes.
 *
 * @example
 * await runtime.sendMessage(new TransferProgress({ jobId, done, total }).toMessage())
 * // in the background
 * TransferProgress.fromMessage(message, jobId)?.done
 */
export class TransferProgress {
  /**
   * @param {object} fields
   * @param {string} fields.jobId
   * @param {number} fields.done the bytes read or sent so far
   * @param {number | null} fields.total the file's size; `null` when the site does not say
   */
  constructor ({ jobId, done, total }) {
    /** @type {string} */
    this.jobId = jobId
    /** @type {number} the bytes read or sent so far */
    this.done = done
    /** @type {number | null} the file's size; `null` when the site does not say */
    this.total = total
  }

  /**
   * @param {unknown} message what arrived
   * @param {string} jobId the job whose progress is awaited
   * @returns {TransferProgress | null} the job's progress it carries; `null` when it is none
   */
  static fromMessage (message, jobId) {
    if (message?.kind !== TRANSFER_KIND || message.progress !== true || message.jobId !== jobId) return null

    const { done, total } = message
    return new TransferProgress({ jobId, done, total })
  }

  /** @returns {object} the progress as it crosses the browser */
  toMessage () {
    const { jobId, done, total } = this
    return { kind: TRANSFER_KIND, progress: true, jobId, done, total }
  }
}

/**
 * The host's answer to a command: the value its method resolved with, or the
 * error it threw. An error crosses as its name, message and own fields
 * (`status`, `size`, `limit`, `reason`, `code`) and is built again as the same
 * class, so `instanceof` and `retryable` work in the background as in the
 * host. Messages of these errors hold ids, sizes and status codes only (SE-5).
 *
 * @example
 * sendResponse(TransferReply.failed(error).toMessage())
 * // in the background
 * TransferReply.fromMessage(message).unwrap()   // the value, or throws the error
 */
export class TransferReply {
  /** @type {unknown} */
  #value
  /** @type {{ name: string, message: string, fields: object } | null} */
  #error

  /**
   * @param {object} fields
   * @param {unknown} [fields.value] what the command resolved with
   * @param {{ name: string, message: string, fields: object } | null} [fields.error] the error it threw, as it crosses
   */
  constructor ({ value, error = null }) {
    this.#value = value
    this.#error = error
  }

  /**
   * @param {unknown} value
   * @returns {TransferReply}
   */
  static resolved (value) {
    return new TransferReply({ value })
  }

  /**
   * @param {Error} error
   * @returns {TransferReply} the error as it crosses: itself when it is a
   *   transfer or web API error, a TransferError naming its kind otherwise
   */
  static failed (error) {
    const ErrorClass = ERRORS_BY_NAME.get(error.name)
    if (ErrorClass && error instanceof ErrorClass) {
      return new TransferReply({ error: { name: error.name, message: error.message, fields: { ...error } } })
    }

    // An error of another kind is a bug in the host; its message may hold anything, so it stays there.
    const message = `the transfer host failed with ${error.name}`
    return new TransferReply({ error: { name: TransferError.prototype.name, message, fields: {} } })
  }

  /**
   * @param {unknown} message what came back
   * @returns {TransferReply | null} the reply it carries; `null` when it is none
   */
  static fromMessage (message) {
    if (message?.kind !== TRANSFER_KIND || typeof message.ok !== 'boolean') return null

    return message.ok ? TransferReply.resolved(message.value) : new TransferReply({ error: message.error })
  }

  /** @returns {object} the reply as it crosses the browser */
  toMessage () {
    if (this.#error) return { kind: TRANSFER_KIND, ok: false, error: this.#error }
    return { kind: TRANSFER_KIND, ok: true, value: this.#value }
  }

  /**
   * @returns {unknown} what the command resolved with
   * @throws {Error} the error the command threw, built again as its class
   */
  unwrap () {
    if (!this.#error) return this.#value

    const { name, message, fields } = this.#error
    const ErrorClass = ERRORS_BY_NAME.get(name) ?? TransferError
    throw new ErrorClass(message, fields)
  }
}
