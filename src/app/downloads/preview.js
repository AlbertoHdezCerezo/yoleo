import { DocumentUrl } from '../../lib/link_scraper/document_url.js'
import { FileTooLargeError, NetworkError, SiteRefusedError } from '../../lib/transfer/index.js'
import { Download } from '../models/download.js'
import { DownloadConfiguration } from '../models/download_configuration.js'
import { FetchStage } from './stages/fetch_stage.js'
import { NOT_DOCUMENT_FORMATS } from './stages/parse_stage.js'

/** @typedef {import('../../lib/transfer/index.js').TransferHost} TransferHost */
/** @typedef {import('../../lib/transfer/index.js').HeldFile} HeldFile */
/** @typedef {import('../../lib/files/index.js').BaseFile} BaseFile */
/** @typedef {import('../models/attempt.js').Attempt} Attempt */

/** The kinds of check, as the view names them. */
const CheckKind = Object.freeze({
  UNREADABLE: 'unreadable',
  OFFLINE: 'offline',
  WEB_PAGE: 'webPage',
  UNSUPPORTED_FORMAT: 'unsupportedFormat',
  OVER_SIZE_LIMIT: 'overSizeLimit',
  OVER_CLOUD_LIMIT: 'overCloudLimit',
  SENT_BEFORE: 'sentBefore',
  PLAIN_HTTP: 'plainHttp'
})

/** The order the view shows the checks in: the four that block sending first, then the warnings. */
const CHECK_ORDER = Object.freeze(Object.values(CheckKind))

// What the transfer host throws when the file cannot be fetched; anything else is a bug.
const FETCH_ERRORS = Object.freeze([NetworkError, SiteRefusedError, FileTooLargeError])

const PLAIN_HTTP = 'http:'

// The transfer host holds a preview's file under an id of its own, never an attempt's.
const PREVIEW_JOB_PREFIX = 'preview-'

/**
 * @typedef {object} PreviewRecord what `DownloadPreviewed` carries, as the view shows it
 * @property {string} url the link
 * @property {string} site the link's host
 * @property {string | null} format the format the file's bytes show (`'pdf'`, `'html'`, …); null when it was not read
 * @property {null} title what the file says; null until the file's kind reads it
 * @property {null} fileName the file's name from the site's answer; null until the transfer host keeps it
 * @property {null} author what the file says; null until the file's kind reads it
 * @property {number | null} size in bytes; null when the site did not give the file
 * @property {null} pages the page count; null until the file's kind reads it
 * @property {string} name the name the download would have (DL-4)
 * @property {string} folderPath the folder the configuration in use proposes
 * @property {Array<Record<string, unknown>>} checks `PreviewCheck#toObject()`s, in the view's order
 */

/**
 * One thing the reader should know before sending: its `kind`, and what the
 * view needs to word it.
 */
class PreviewCheck {
  /**
   * @param {string} kind one of CheckKind
   * @param {Record<string, unknown>} [details] the codes, sizes, times and paths the view words it with
   */
  constructor (kind, details = {}) {
    /** @type {string} */
    this.kind = kind
    /** @type {Readonly<Record<string, unknown>>} */
    this.details = Object.freeze({ ...details })
    Object.freeze(this)
  }

  /** @returns {Record<string, unknown>} `{ kind, ...details }` */
  toObject () {
    return { kind: this.kind, ...this.details }
  }
}

/**
 * What a link would send and where, before it is sent (UC5, DL-5): the file
 * behind it, read once through the transfer host and dropped, the name and
 * folder a download of it would have, and the checks the view shows. A file
 * the reMarkable cannot open (DL-3) is a blocking check; one over the
 * configuration's limit (DL-14) or the cloud's (DL-18), sent before (DL-6),
 * or behind a plain-HTTP link, a warning. The limits and the formats are the
 * fetch and parse stages' own. See docs/design/downloads.md#previewing.
 *
 * Links, names and sites are the reader's: never logged (SE-5).
 *
 * @example
 * const preview = await Preview.read('https://arxiv.org/pdf/1706.03762.pdf', { transfers })
 * preview.toObject() // { url, site: 'arxiv.org', format: 'pdf', size: 2215244, name: '1706.03762', folderPath: '/YoLeo', checks: [], … }
 */
export class Preview {
  /** @type {string} */
  #link
  /** @type {DownloadConfiguration} */
  #configuration
  /** @type {Attempt | null} */
  #sentBefore
  /** @type {HeldFile | null} the file, once fetched */
  #file = null
  /** @type {BaseFile | null} what the file is, once parsed */
  #parsed = null
  /** @type {Error | null} why the file could not be fetched */
  #fetchError = null
  /** @type {boolean} whether the browser had a connection when the fetch failed */
  #online = true

  /**
   * Reads the file behind `link`: fetches it, up to the cloud's limit so its
   * size is known even over the configuration's, tells what it is, then
   * drops it. Starting the download fetches it again.
   *
   * @param {string} link a web address
   * @param {object} services
   * @param {TransferHost} services.transfers fetches, parses and drops the file
   * @returns {Promise<Preview>}
   * @throws {unknown} anything the transfer host throws besides a fetch's failure: a bug
   */
  static async read (link, { transfers }) {
    const [configuration, sentBefore] = await Promise.all([DownloadConfiguration.forLink(link), Download.sentBefore(link)])
    const preview = new Preview({ link, configuration, sentBefore })
    await preview.#readFile(transfers)
    return preview
  }

  /**
   * @param {object} sources
   * @param {string} sources.link a web address
   * @param {DownloadConfiguration} sources.configuration the configuration a download of it would use
   * @param {Attempt | null} sources.sentBefore the last attempt that took it to the reMarkable
   */
  constructor ({ link, configuration, sentBefore }) {
    this.#link = link
    this.#configuration = configuration
    this.#sentBefore = sentBefore
  }

  /** @returns {PreviewRecord} */
  toObject () {
    return {
      url: this.#link,
      site: new DocumentUrl(this.#link).hostname,
      format: this.#parsed?.format ?? null,
      title: null,
      fileName: null,
      author: null,
      size: this.#file?.size ?? this.#fetchError?.size ?? null,
      pages: null,
      name: Download.nameFor(this.#link),
      folderPath: this.#configuration.folderPath,
      checks: this.#checks.map(check => check.toObject())
    }
  }

  /**
   * Fetches, parses and releases the file under an id of its own. A fetch
   * that fails holds nothing, so there is nothing to release.
   *
   * @param {TransferHost} transfers
   */
  async #readFile (transfers) {
    const jobId = `${PREVIEW_JOB_PREFIX}${crypto.randomUUID()}`
    try {
      this.#file = await transfers.download(jobId, this.#link, { maxBytes: FetchStage.maxBytes({ sizeLimit: null }) })
    } catch (error) {
      if (!FETCH_ERRORS.some(Kind => error instanceof Kind)) throw error
      this.#fetchError = error
      this.#online = navigator.onLine
      return
    }

    try {
      this.#parsed = await transfers.parse(jobId)
    } finally {
      transfers.release(jobId)
    }
  }

  /** @returns {PreviewCheck[]} in the view's order */
  get #checks () {
    return [this.#fetchCheck, this.#formatCheck, this.#sizeLimitCheck, this.#sentBeforeCheck, this.#plainHttpCheck]
      .filter(check => check !== null)
      .toSorted((one, other) => CHECK_ORDER.indexOf(one.kind) - CHECK_ORDER.indexOf(other.kind))
  }

  /** @returns {PreviewCheck | null} why the file could not be fetched */
  get #fetchCheck () {
    const error = this.#fetchError
    if (error instanceof FileTooLargeError) return new PreviewCheck(CheckKind.OVER_CLOUD_LIMIT, { size: error.size, limit: error.limit })
    if (error instanceof SiteRefusedError) return new PreviewCheck(CheckKind.UNREADABLE, { status: error.status })
    if (error === null) return null
    // A network failure: no answer, or a site YoLeo has no access to, unless the browser is offline.
    return this.#online
      ? new PreviewCheck(CheckKind.UNREADABLE, { status: null })
      : new PreviewCheck(CheckKind.OFFLINE, { site: new DocumentUrl(this.#link).hostname })
  }

  /** @returns {PreviewCheck | null} a page or nothing instead of a document, or a format the reMarkable cannot open (DL-3) */
  get #formatCheck () {
    if (this.#parsed === null || this.#parsed.supported) return null
    if (NOT_DOCUMENT_FORMATS.includes(this.#parsed.format)) return new PreviewCheck(CheckKind.WEB_PAGE)
    return new PreviewCheck(CheckKind.UNSUPPORTED_FORMAT, { format: this.#parsed.format })
  }

  /** @returns {PreviewCheck | null} over the configuration's limit (DL-14), the one the download would stop at */
  get #sizeLimitCheck () {
    if (this.#file === null || this.#file.size <= FetchStage.maxBytes(this.#configuration)) return null

    const { sizeLimit, site } = this.#configuration
    return new PreviewCheck(CheckKind.OVER_SIZE_LIMIT, { size: this.#file.size, limit: sizeLimit, site })
  }

  /** @returns {PreviewCheck | null} the link reached the reMarkable before (DL-6) */
  get #sentBeforeCheck () {
    if (this.#sentBefore === null) return null

    const { finishedAt, folderPath } = this.#sentBefore
    return new PreviewCheck(CheckKind.SENT_BEFORE, { sentAt: finishedAt, folderPath })
  }

  /** @returns {PreviewCheck | null} the link is not encrypted */
  get #plainHttpCheck () {
    return new URL(this.#link).protocol === PLAIN_HTTP ? new PreviewCheck(CheckKind.PLAIN_HTTP) : null
  }
}
