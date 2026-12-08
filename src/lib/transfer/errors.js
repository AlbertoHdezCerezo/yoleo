/**
 * The kinds of failure of the transfer library. Each says, through
 * `retryable`, whether trying the same download again may work, so automatic
 * retries (PE-6) and Try again (SH-2) only happen when they can.
 *
 * Messages carry status codes, sizes and durations only: never the link, which
 * is the user's (SE-5).
 *
 * Each error's `name` is set on its prototype, rather than read from the
 * constructor, so it survives minification. The kinds are named
 * `Transfer.<kind>` so a log tells them apart from the cloud library's errors
 * of the same kind (`WebApi.NetworkError`).
 *
 * @example
 * try {
 *   await downloader.download(link, { signal, maxBytes })
 * } catch (error) {
 *   if (error instanceof SiteRefusedError && error.status === 401) askToSignIn()
 *   else if (error.retryable) retryLater()
 * }
 */
export class TransferError extends Error {
  /**
   * @param {string} message what failed, with status codes, sizes and durations only
   * @param {{ cause?: unknown }} [options] the original error, when there is one
   */
  constructor (message, { cause } = {}) {
    // Without a cause, no `cause` property at all, so logs do not show one.
    super(message, cause === undefined ? undefined : { cause })
  }

  /**
   * Whether trying the same download again later may work. It comes from the kind.
   *
   * @type {boolean}
   */
  get retryable () {
    return false
  }
}
TransferError.prototype.name = 'TransferError'

/**
 * No connection, the connection dropped while reading, no bytes for too long,
 * or an answer saying to come back later (5xx, 408, 429): try again later.
 */
export class NetworkError extends TransferError {
  get retryable () {
    return true
  }
}
NetworkError.prototype.name = 'Transfer.NetworkError'

/** The site answered with a status that is not 2xx and not worth retrying (401, 403, 404, …). */
export class SiteRefusedError extends TransferError {
  /**
   * @param {string} message what failed
   * @param {{ status: number, cause?: unknown }} options `status` is the site's HTTP status
   */
  constructor (message, { status, cause }) {
    super(message, { cause })
    /** @type {number} the site's HTTP status */
    this.status = status
  }
}
SiteRefusedError.prototype.name = 'Transfer.SiteRefusedError'

/** The file is over the size YoLeo accepts for it (DL-14, DL-18). */
export class FileTooLargeError extends TransferError {
  /**
   * @param {string} message what failed
   * @param {{ size: number, limit: number }} options `size` is the file's size as
   *   far as it is known (its `Content-Length`, or the bytes read when it was
   *   stopped); `limit` the size it went over
   */
  constructor (message, { size, limit }) {
    super(message)
    /** @type {number} the file's size as far as it is known, in bytes */
    this.size = size
    /** @type {number} the size it went over, in bytes */
    this.limit = limit
  }
}
FileTooLargeError.prototype.name = 'Transfer.FileTooLargeError'

/**
 * The download stopped because its caller asked it to: its signal aborted.
 * Not a failure: it carries the signal's reason, unchanged, and what was
 * fetched so far, so the download can continue from it later.
 */
export class DownloadInterruptedError extends TransferError {
  /**
   * @param {string} message what stopped, with sizes and durations only
   * @param {{ reason: unknown, partial: import('./partial_download.js').PartialDownload }} options
   *   `reason` is the signal's reason; `partial` the bytes fetched so far and their validators
   */
  constructor (message, { reason, partial }) {
    super(message)
    /** @type {unknown} the signal's reason, unchanged */
    this.reason = reason
    /** @type {import('./partial_download.js').PartialDownload} the bytes fetched so far and their validators */
    this.partial = partial
  }
}
DownloadInterruptedError.prototype.name = 'Transfer.DownloadInterruptedError'
