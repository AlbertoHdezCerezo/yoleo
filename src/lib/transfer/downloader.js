import { FileTooLargeError, NetworkError, SiteRefusedError, TransferError } from './errors.js'

/** @typedef {import('../logging/logger.js').Logger} Logger */

/**
 * How far a download has got.
 *
 * @typedef {object} DownloadProgress
 * @property {number} done the bytes read so far
 * @property {number | null} total the file's size from its `Content-Length`, or `null` when the site does not say
 */

/** How long a download may go without a byte, unless told otherwise. */
const DEFAULT_IDLE_TIMEOUT_MS = 30_000

/** The context of every log of the transfer library. */
const LOG_CONTEXT = Object.freeze({ area: 'transfer' })

const REQUEST_TIMEOUT = 408
const TOO_MANY_REQUESTS = 429
const FIRST_SERVER_ERROR = 500

/** Progress is logged at most once per tenth of the file. */
const PROGRESS_LOG_STEPS = 10

/**
 * Fetches a document from a website into memory, as a `Blob`. It streams the
 * body so it can report progress (DL-12), stop when asked, and stop as soon as
 * the file is over the size limit, without holding it all first (DL-14, DL-18,
 * PE-11). It knows nothing of stages: the fetch stage wraps it.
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
   * whole.
   *
   * @param {string} link the file's address; never logged
   * @param {object} [options]
   * @param {AbortSignal} [options.signal] stops the download when aborted
   * @param {number} [options.maxBytes] the largest file accepted, in bytes (no limit unless given)
   * @param {(progress: DownloadProgress) => void} [options.onProgress] called after each chunk read
   * @returns {Promise<Blob>} the file, with the site's `Content-Type` as its `type`
   * @throws {NetworkError} on no connection, a dropped connection, no bytes
   *   for the idle timeout, HTTP 5xx, 408 or 429
   * @throws {SiteRefusedError} on any other status that is not 2xx
   * @throws {FileTooLargeError} when the file is over `maxBytes`
   * @throws {unknown} `signal.reason`, unchanged, when `signal` is aborted
   */
  async download (link, { signal, maxBytes = Infinity, onProgress = () => {} } = {}) {
    const startedAt = Date.now()
    const idleTimeout = new IdleTimeout(this.#idleTimeoutMs)
    // Aborting it stops the request and its body, which `fetch` then rejects.
    const stop = signal ? AbortSignal.any([signal, idleTimeout.signal]) : idleTimeout.signal

    try {
      const response = await this.#request(link, stop)
      const blob = await this.#read(response, { maxBytes, onProgress, idleTimeout })
      this.#logger.info(`read ${blob.size} bytes in ${Date.now() - startedAt} ms`, LOG_CONTEXT)
      return blob
    } catch (error) {
      const failure = failureFrom(error, { signal, idleTimeout })
      this.#logFailure(failure, { askedToStop: signal?.aborted, startedAt })
      throw failure
    } finally {
      idleTimeout.clear()
    }
  }

  /** Sends the request and returns the answer when its status is 2xx. */
  async #request (link, signal) {
    // Called unbound: the browser's fetch refuses any `this` but the global one.
    const fetch = this.#fetch
    const response = await fetch(link, { method: 'GET', credentials: 'include', signal })
    this.#logger.info(`HTTP ${response.status}, Content-Length ${response.headers.get('content-length') ?? 'unknown'}`, LOG_CONTEXT)
    if (response.ok) return response

    await response.body?.cancel()
    if (isWorthRetrying(response.status)) throw new NetworkError(`HTTP ${response.status}`)
    throw new SiteRefusedError(`HTTP ${response.status}`, { status: response.status })
  }

  /** Reads the body, chunk by chunk, into one `Blob`. */
  async #read (response, { maxBytes, onProgress, idleTimeout }) {
    const total = contentLengthOf(response)
    if (total !== null && total > maxBytes) {
      await response.body.cancel()
      throw new FileTooLargeError(`Content-Length ${total} bytes is over the limit of ${maxBytes}`, { size: total, limit: maxBytes })
    }

    const chunks = []
    let done = 0
    // Leaving the loop by throwing cancels the body.
    for await (const chunk of response.body) {
      idleTimeout.restart()
      done += chunk.byteLength
      if (done > maxBytes) throw new FileTooLargeError(`${done} bytes read, over the limit of ${maxBytes}`, { size: done, limit: maxBytes })

      chunks.push(chunk)
      onProgress({ done, total })
      this.#logProgress(done - chunk.byteLength, done, total)
    }
    return new Blob(chunks, { type: response.headers.get('content-type') ?? '' })
  }

  /** Logs the bytes read when they cross into a new tenth of the file. */
  #logProgress (before, done, total) {
    if (total === null) return

    const tenth = (bytes) => Math.floor(bytes * PROGRESS_LOG_STEPS / total)
    if (tenth(done) > tenth(before)) this.#logger.debug(`${done} of ${total} bytes`, LOG_CONTEXT)
  }

  #logFailure (failure, { askedToStop, startedAt }) {
    const tookMs = Date.now() - startedAt

    if (askedToStop) this.#logger.info(`stopped when asked after ${tookMs} ms`, LOG_CONTEXT)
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
 * What a download that failed with `error` rejects with: the caller's reason
 * when it asked to stop, a NetworkError on the idle timeout or a failed
 * connection, or the TransferError thrown.
 *
 * @param {unknown} error
 * @param {{ signal?: AbortSignal, idleTimeout: IdleTimeout }} stops
 * @returns {unknown}
 */
function failureFrom (error, { signal, idleTimeout }) {
  if (signal?.aborted) return signal.reason
  if (idleTimeout.signal.aborted) return idleTimeout.signal.reason
  if (error instanceof TransferError) return error
  return new NetworkError(`connection failed (${error.name})`, { cause: error })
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
