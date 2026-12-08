import { DownloadInterruptedError, FileTooLargeError, NetworkError, SiteRefusedError, TransferError } from './errors.js'
import { LOG_CONTEXT } from './log_context.js'
import { PartialDownload } from './partial_download.js'

/** @typedef {import('../logging/logger.js').Logger} Logger */

/**
 * How far a download has got.
 *
 * @typedef {object} DownloadProgress
 * @property {number} done the bytes of the file read so far, those a continued download kept included
 * @property {number | null} total the file's size from its `Content-Length` (plus the bytes kept, when
 *   continuing), or `null` when the site does not say
 */

/** How long a download may go without a byte, unless told otherwise. */
const DEFAULT_IDLE_TIMEOUT_MS = 30_000

const PARTIAL_CONTENT = 206
const RANGE_NOT_SATISFIABLE = 416
/** The answers to a range request that ask for the whole file again: a range refused, or one not where asked. */
const RANGE_REFUSALS = [PARTIAL_CONTENT, RANGE_NOT_SATISFIABLE]
/** `bytes <first>-<last>/<size or *>`: the first byte is captured. */
const CONTENT_RANGE = /^bytes (\d+)-\d+\/(?:\d+|\*)$/
const REQUEST_TIMEOUT = 408
const TOO_MANY_REQUESTS = 429
const FIRST_SERVER_ERROR = 500

/** Progress is logged at most once per tenth of the file. */
const PROGRESS_LOG_STEPS = 10

/**
 * Fetches a document from a website into memory, as a `Blob`. It streams the
 * body so it can report progress (DL-12), stop when asked, and stop as soon as
 * the file is over the size limit, without holding it all first (DL-14, DL-18,
 * PE-11). Stopped when asked, it hands back the bytes so far, and continues
 * from them when the site allows it (DL-16). It knows nothing of stages: the
 * fetch stage wraps it.
 *
 * The link is the user's: it is sent, never logged nor put in an error (SE-5).
 *
 * @example
 * const downloader = new Downloader({ fetch, logger })
 * const blob = await downloader.download(link, {
 *   signal: controller.signal,
 *   maxBytes: 100 * 1024 * 1024,
 *   onProgress: ({ done, total }) => showProgress(done, total)
 * })
 *
 * // Stopped by its signal, it rejects with a DownloadInterruptedError; it continues with its partial.
 * const rest = await downloader.download(link, { from: error.partial, signal, maxBytes, onProgress })
 */
export class Downloader {
  /** @type {typeof fetch} */
  #fetch
  /** @type {Logger} */
  #logger
  /** @type {number} */
  #idleTimeoutMs

  /**
   * @param {object} dependencies
   * @param {typeof fetch} dependencies.fetch sends the request
   * @param {Logger} dependencies.logger
   * @param {number} [dependencies.idleTimeoutMs] how long a download may go
   *   without a byte before it stops (30 seconds unless given)
   */
  constructor ({ fetch, logger, idleTimeoutMs = DEFAULT_IDLE_TIMEOUT_MS }) {
    this.#fetch = fetch
    this.#logger = logger
    this.#idleTimeoutMs = idleTimeoutMs
  }

  /**
   * Fetches the file at `link`, with the site's own cookies, and returns it
   * whole. Given `from`, what an interrupted download had fetched, it asks
   * the site for the rest only (`Range`, `If-Range`), and fetches the file
   * from the start when the site does not allow it or the file changed.
   *
   * @param {string} link the file's address; never logged
   * @param {object} [options]
   * @param {PartialDownload | null} [options.from] what an interrupted download of the same link had fetched
   * @param {AbortSignal} [options.signal] stops the download when aborted
   * @param {number} [options.maxBytes] the largest file accepted, in bytes, the bytes in `from`
   *   included (no limit unless given)
   * @param {(progress: DownloadProgress) => void} [options.onProgress] called after each chunk read,
   *   counting the bytes in `from` when it continues
   * @returns {Promise<Blob>} the file, with the site's `Content-Type` as its `type`
   * @throws {NetworkError} on no connection, a dropped connection, no bytes
   *   for the idle timeout, HTTP 5xx, 408 or 429
   * @throws {SiteRefusedError} on any other status that is not 2xx
   * @throws {FileTooLargeError} when the file is over `maxBytes`
   * @throws {DownloadInterruptedError} when `signal` is aborted, with its reason, unchanged, and
   *   the bytes fetched so far
   */
  async download (link, { from = null, signal, maxBytes = Infinity, onProgress = () => {} } = {}) {
    const startedAt = Date.now()
    const idleTimeout = new IdleTimeout(this.#idleTimeoutMs)
    // Aborting it stops the request and its body, which `fetch` then rejects.
    const stop = signal ? AbortSignal.any([signal, idleTimeout.signal]) : idleTimeout.signal
    const received = new ReceivedBytes(from)

    try {
      const response = await this.#answer(link, received, stop)
      await this.#read(response, received, { maxBytes, onProgress, idleTimeout })
      this.#logger.info(`read ${received.size} bytes in ${Date.now() - startedAt} ms`, LOG_CONTEXT)
      return received.blob
    } catch (error) {
      const failure = failureFrom(error, { signal, idleTimeout, received })
      this.#logFailure(failure, { askedToStop: signal?.aborted, startedAt })
      throw failure
    } finally {
      idleTimeout.clear()
    }
  }

  /**
   * The answer whose body to read: the rest of the file when the site
   * continues `received`, otherwise the whole file, and then `received`
   * starts over.
   *
   * @param {string} link
   * @param {ReceivedBytes} received
   * @param {AbortSignal} signal
   * @returns {Promise<Response>} with a 2xx status
   */
  async #answer (link, received, signal) {
    if (received.continuable) {
      const response = await this.#request(link, signal, received.rangeHeaders)
      if (continues(response, received.size)) {
        this.#logger.info(`continuing after ${received.size} bytes`, LOG_CONTEXT)
        received.continueWith(response)
        return response
      }
      // 200: the site does not allow continuing, or the file changed. Any other status fails the same way as without a range.
      if (!RANGE_REFUSALS.includes(response.status)) return this.#startingOver(response, received)

      // 416, or a 206 that does not start where the bytes kept end: ask again for the whole file.
      await response.body?.cancel()
      this.#logger.info(`HTTP ${response.status} to the range asked for`, LOG_CONTEXT)
    }
    return this.#startingOver(await this.#request(link, signal), received)
  }

  /** Sends the request, with `headers` added, and returns the answer whatever its status. */
  async #request (link, signal, headers = {}) {
    // Called unbound: the browser's fetch refuses any `this` but the global one.
    const fetch = this.#fetch
    const response = await fetch(link, { method: 'GET', credentials: 'include', headers, signal })
    this.#logger.info(`HTTP ${response.status}, Content-Length ${response.headers.get('content-length') ?? 'unknown'}`, LOG_CONTEXT)
    return response
  }

  /** Drops what `received` kept, for the whole file `response` brings; the response when its status is 2xx. */
  async #startingOver (response, received) {
    await this.#validateSuccess(response)
    if (received.size > 0) this.#logger.info(`starting over: dropping the ${received.size} bytes kept`, LOG_CONTEXT)
    received.startOver(response)
    return response
  }

  async #validateSuccess (response) {
    if (response.ok) return

    await response.body?.cancel()
    if (isWorthRetrying(response.status)) throw new NetworkError(`HTTP ${response.status}`)
    throw new SiteRefusedError(`HTTP ${response.status}`, { status: response.status })
  }

  /** Reads the body, chunk by chunk, into `received`. */
  async #read (response, received, { maxBytes, onProgress, idleTimeout }) {
    const length = contentLengthOf(response)
    const total = length === null ? null : received.size + length
    if (total !== null && total > maxBytes) {
      await response.body.cancel()
      throw new FileTooLargeError(`Content-Length ${total} bytes is over the limit of ${maxBytes}`, { size: total, limit: maxBytes })
    }

    // Leaving the loop by throwing cancels the body.
    for await (const chunk of response.body) {
      idleTimeout.restart()
      const before = received.size
      const done = before + chunk.byteLength
      if (done > maxBytes) throw new FileTooLargeError(`${done} bytes read, over the limit of ${maxBytes}`, { size: done, limit: maxBytes })

      received.add(chunk)
      onProgress({ done, total })
      this.#logProgress(before, done, total)
    }
  }

  /** Logs the bytes read when they cross into a new tenth of the file. */
  #logProgress (before, done, total) {
    if (total === null) return

    const tenth = (bytes) => Math.floor(bytes * PROGRESS_LOG_STEPS / total)
    if (tenth(done) > tenth(before)) this.#logger.debug(`${done} of ${total} bytes`, LOG_CONTEXT)
  }

  #logFailure (failure, { askedToStop, startedAt }) {
    const tookMs = Date.now() - startedAt

    if (askedToStop) this.#logger.info(`stopped when asked after ${tookMs} ms, with ${failure.partial.size} bytes`, LOG_CONTEXT)
    // A TransferError's message holds status codes, sizes and durations only (SE-5).
    else this.#logger.warn(`${failure.message} (after ${tookMs} ms)`, LOG_CONTEXT)
  }
}

/** A signal that aborts, with a NetworkError, once `ms` pass without a restart. */
class IdleTimeout {
  #controller = new AbortController()
  /** @type {number} */
  #ms
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  #timer

  /** @param {number} ms */
  constructor (ms) {
    this.#ms = ms
    this.restart()
  }

  /** @type {AbortSignal} */
  get signal () {
    return this.#controller.signal
  }

  restart () {
    clearTimeout(this.#timer)
    this.#timer = setTimeout(() => this.#controller.abort(new NetworkError(`no bytes for ${this.#ms} ms`)), this.#ms)
  }

  clear () {
    clearTimeout(this.#timer)
  }
}

/**
 * The bytes a download has read, joined to those it continues, and the
 * validators of the answer that started them.
 */
class ReceivedBytes {
  /** @type {Blob} the bytes continued, from before this download */
  #kept
  /** @type {Uint8Array[]} the chunks read since */
  #chunks = []
  /** @type {number} */
  #size
  /** @type {string} */
  #type
  /** @type {string | null} */
  #etag
  /** @type {string | null} */
  #lastModified
  /** @type {string | null} what If-Range carries */
  #validator

  /** @param {PartialDownload | null} from what an interrupted download had fetched */
  constructor (from) {
    this.#kept = from?.bytes ?? new Blob([])
    this.#size = this.#kept.size
    this.#type = this.#kept.type
    this.#etag = from?.etag ?? null
    this.#lastModified = from?.lastModified ?? null
    this.#validator = from?.validator ?? null
  }

  /** @type {number} the bytes received, those continued included */
  get size () {
    return this.#size
  }

  /**
   * Whether to ask the site for the rest only: there are bytes to continue,
   * and a validator to check the file has not changed since.
   *
   * @type {boolean}
   */
  get continuable () {
    return this.#size > 0 && this.#validator !== null
  }

  /** @type {Record<string, string>} the headers asking for the rest of the file, if it has not changed */
  get rangeHeaders () {
    return { Range: `bytes=${this.#size}-`, 'If-Range': this.#validator }
  }

  /** @type {Blob} every byte received, in one Blob */
  get blob () {
    return new Blob([this.#kept, ...this.#chunks], { type: this.#type })
  }

  /** @type {PartialDownload} the bytes received so far, to continue from */
  get partial () {
    return new PartialDownload({ bytes: this.blob, etag: this.#etag, lastModified: this.#lastModified })
  }

  /** @param {Uint8Array} chunk */
  add (chunk) {
    this.#chunks.push(chunk)
    this.#size += chunk.byteLength
  }

  /** @param {Response} response the rest of the file */
  continueWith (response) {
    this.#type = response.headers.get('content-type') ?? this.#type
  }

  /** @param {Response} response the whole file, whose validators the bytes now carry */
  startOver (response) {
    this.#kept = new Blob([])
    this.#chunks = []
    this.#size = 0
    this.#type = response.headers.get('content-type') ?? ''
    this.#etag = response.headers.get('etag')
    this.#lastModified = response.headers.get('last-modified')
  }
}

/**
 * What a download that failed with `error` rejects with: a
 * DownloadInterruptedError when the caller asked it to stop, a NetworkError
 * on the idle timeout or a failed connection, or the TransferError thrown.
 *
 * @param {unknown} error
 * @param {{ signal?: AbortSignal, idleTimeout: IdleTimeout, received: ReceivedBytes }} stops
 * @returns {unknown}
 */
function failureFrom (error, { signal, idleTimeout, received }) {
  if (signal?.aborted) return new DownloadInterruptedError(`stopped after ${received.size} bytes`, { reason: signal.reason, partial: received.partial })
  if (idleTimeout.signal.aborted) return idleTimeout.signal.reason
  if (error instanceof TransferError) return error
  return new NetworkError(`connection failed (${error.name})`, { cause: error })
}

/**
 * Whether `response` is the rest of the file from byte `size` on: a 206
 * whose `Content-Range` starts there.
 *
 * @param {Response} response
 * @param {number} size the bytes kept
 * @returns {boolean}
 */
function continues (response, size) {
  if (response.status !== PARTIAL_CONTENT) return false

  const start = CONTENT_RANGE.exec(response.headers.get('content-range') ?? '')?.[1]
  return Number(start) === size
}

/** Whether a status that is not 2xx says to come back later. */
function isWorthRetrying (status) {
  return status >= FIRST_SERVER_ERROR || status === REQUEST_TIMEOUT || status === TOO_MANY_REQUESTS
}

/** The answer's `Content-Length` in bytes, or `null` when it has none it can be read from. */
function contentLengthOf (response) {
  const bytes = Number.parseInt(response.headers.get('content-length'), 10)
  return Number.isFinite(bytes) ? bytes : null
}
