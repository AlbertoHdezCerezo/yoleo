import { BaseStage } from '../../../lib/pipeline/index.js'
import { BaseApi } from '../../../lib/remarkable_cloud/base_api/base_api.js'
import { ANOTHER_ACCOUNT } from '../../../lib/remarkable_cloud/web_api/errors.js'
import { NoAccountError } from '../../models/errors.js'

/** @typedef {import('../../../lib/transfer/index.js').TransferHost} TransferHost */
/** @typedef {import('../../../lib/transfer/index.js').HeldFile} HeldFile */
/** @typedef {import('../../../lib/transfer/uploader.js').UploadProgress} UploadProgress */
/** @typedef {import('../../../lib/link_scraper/document_link.js').DocumentFormat} DocumentFormat */
/** @typedef {import('../../../lib/pipeline/base_stage.js').StageProgress} StageProgress */
/** @typedef {import('../../../lib/pipeline/index.js').StageFailure} StageFailure */

/** How many sends the background worker's send lane runs at once: one, so documents arrive one at a time (PE-4). */
export const SEND_CONCURRENCY = 1

/**
 * The last stage of a download: the transfer host places the held file on
 * the reMarkable, in the chosen folder under the chosen name (DL-10), and
 * every way that can fail becomes a reason the user understands, saying
 * whether Try again can help (SH-1, SH-2). A lost connection is retried on
 * its own (PE-6). The file goes to the account YoLeo is connected to, never
 * to another one the browser is signed in to: the host connects only to
 * YoLeo's account, and validates it again before every send (#140, PA-5).
 * See docs/design/downloads.md.
 *
 * It declares neither pause nor cancel: once sending starts, it finishes
 * (DL-16, DL-17). The transfer host is given when the pipeline is built,
 * with `SendStage.using`, as for the other stages. The folder path and the
 * name are the user's: sent, never logged (SE-5).
 *
 * @example
 * const pipeline = new Pipeline({ stages: [SendStage.using({ transfers })] })
 * // context { file, accountId, format, folderPath, name } → { documentId }
 */
export class SendStage extends BaseStage {
  static {
    this.named('send')
    this.label('Sending to your reMarkable')
    this.fails('NO_ACCOUNT', { retryable: true })
    this.fails('NO_CONNECTION', { retryable: true, transient: true })
    this.fails('CLOUD_UNREACHABLE', { retryable: true, transient: true })
    this.fails('ACCESS_LOST', { retryable: true })
    this.fails('OTHER_ACCOUNT', { retryable: true })
    this.fails('OVER_CLOUD_LIMIT', { retryable: false })
    this.fails('CLOUD_REFUSED', { retryable: false })
    this.fails('CLOUD_CHANGED', { retryable: false })
  }

  /** @type {TransferHost} */
  #transfers
  /** @type {() => boolean} */
  #isOnline

  /**
   * The stage class to give the pipeline: a SendStage whose every instance
   * sends through `transfers`.
   *
   * @param {object} dependencies
   * @param {TransferHost} dependencies.transfers holds the files and sends them
   * @param {() => boolean} [dependencies.isOnline] whether the browser has a connection
   * @returns {typeof SendStage}
   */
  static using ({ transfers, isOnline }) {
    return class extends this {
      constructor () {
        super({ transfers, isOnline })
      }
    }
  }

  /**
   * @param {object} dependencies
   * @param {TransferHost} dependencies.transfers holds the files and sends them
   * @param {() => boolean} [dependencies.isOnline] whether the browser has a connection; `navigator.onLine` unless given
   */
  constructor ({ transfers, isOnline = () => navigator.onLine }) {
    super()
    this.#transfers = transfers
    this.#isOnline = isOnline
  }

  /**
   * Has the transfer host send the job's file to the connected account,
   * reporting its progress as it comes. With no account connected, it fails
   * at once, without reaching the cloud, and the download is kept to be
   * tried again after connecting (DL-15).
   *
   * @param {object} context
   * @param {string | null} context.accountId the connected account's id; null when none is
   * @param {DocumentFormat} context.format what the parse stage found the file to be
   * @param {string} context.folderPath where the document goes (`'/YoLeo'`); never logged
   * @param {string} context.name the document's name; never logged
   * @param {object} tools
   * @param {string} tools.jobId the job whose file is sent
   * @param {(progress: StageProgress) => void} tools.onProgress
   * @returns {Promise<{ documentId: string }>} the new document's id
   * @throws {StageFailure} for one of the reasons declared above
   * @throws {unknown} anything else the host throws, unchanged: the pipeline makes it `INTERNAL`
   */
  async run ({ accountId, format, folderPath, name }, { jobId, onProgress }) {
    if (accountId === null) throw this.failure('NO_ACCOUNT')

    try {
      const documentId = await this.#transfers.upload(jobId, {
        accountId,
        format,
        folderPath,
        name,
        onProgress: ({ done, total }) => onProgress({ fraction: done / total, done, total })
      })
      return { documentId }
    } catch (error) {
      throw this.#failureFor(error)
    }
  }

  /**
   * @param {unknown} error what the transfer host threw
   * @returns {unknown} the stage's failure for it, with the error's kind (and the access's
   *   `reason`) as details, never the folder path or the name (SE-5); or the error itself
   *   when it is not a send's
   */
  #failureFor (error) {
    // The account was disconnected after the download was queued: the host connects only to YoLeo's (DL-15).
    if (error instanceof NoAccountError) return this.#failureOf('NO_ACCOUNT', error)
    if (error instanceof BaseApi.NetworkError) return this.#failureOf(this.#isOnline() ? 'CLOUD_UNREACHABLE' : 'NO_CONNECTION', error)
    if (error instanceof BaseApi.AccessLostError) return this.#failureOf(accessLostReasonFor(error.reason), error, { reason: error.reason })
    if (error instanceof BaseApi.FileTooLargeError) return this.#failureOf('OVER_CLOUD_LIMIT', error)
    if (error instanceof BaseApi.CloudRejectedError) return this.#failureOf('CLOUD_REFUSED', error)
    if (error instanceof BaseApi.ProtocolError) return this.#failureOf('CLOUD_CHANGED', error)
    return error
  }

  /**
   * @param {string} reason
   * @param {Error} error
   * @param {Record<string, unknown>} [details] more than the error's kind
   * @returns {StageFailure}
   */
  #failureOf (reason, error, details = {}) {
    return this.failure(reason, { kind: error.name, ...details })
  }
}

/**
 * Signed in to another account, the user signs in with the right one; signed out, signs in again (F3, PA-5).
 *
 * @param {string | undefined} reason how the access was lost, in the cloud library's words
 * @returns {string}
 */
function accessLostReasonFor (reason) {
  return reason === ANOTHER_ACCOUNT ? 'OTHER_ACCOUNT' : 'ACCESS_LOST'
}
