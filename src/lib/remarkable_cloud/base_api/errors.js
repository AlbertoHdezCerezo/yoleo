/**
 * The kinds of failure of the reMarkable cloud library. Each API (`WebApi`,
 * later `InternalApi`) defines its own error of every kind, extending the one
 * here, and only ever throws its own, plus the shared ArgumentError and
 * NotImplementedError; so a caller can handle a kind the same
 * way whatever the API (`error instanceof BaseApi.AccessLostError`), while
 * `error.name` (`'WebApi.AccessLostError'`) says which API it came from.
 *
 * Messages carry ids, counts and status codes only: never a token, cookie,
 * address or name (SE-5).
 *
 * Each error's `name` is set on its prototype, rather than read from the
 * constructor, so it survives minification. An API names its own errors the
 * same way: `NetworkError.prototype.name = 'WebApi.NetworkError'`.
 *
 * @example
 * try {
 *   await document.rename('Dune (2021)')
 * } catch (error) {
 *   if (error instanceof BaseApi.DocumentGoneError) markAsGone(document)
 *   else if (error.retryable) retryLater()
 * }
 */
export class CloudError extends Error {
  /**
   * @param {string} message what failed, with ids, counts and status codes only
   * @param {{ cause?: unknown }} [options] the original error, when there is one
   */
  constructor (message, { cause } = {}) {
    // Without a cause, no `cause` property at all, so logs do not show one.
    super(message, cause === undefined ? undefined : { cause })
  }

  /**
   * Whether trying the same thing again later may work (R3). It comes from the
   * kind, so it is the same for every API.
   *
   * @type {boolean}
   */
  get retryable () {
    return false
  }
}
CloudError.prototype.name = 'BaseApi.CloudError'

/** No network, a timeout or a server error (5xx): try again later (F1). */
export class NetworkError extends CloudError {
  get retryable () {
    return true
  }
}
NetworkError.prototype.name = 'BaseApi.NetworkError'

/**
 * YoLeo cannot reach the account any more: the web login ran out and cannot be
 * renewed, the browser is signed in to another account, or (later) the pairing
 * was withdrawn. The user connects again (F3, PA-5).
 */
export class AccessLostError extends CloudError {
  /**
   * @param {string} message what failed
   * @param {{ reason?: string, cause?: unknown }} [options] `reason` says how
   *   the access was lost, in each API's own words (WebApi's `'signed-out'`
   *   and `'another-account'`)
   */
  constructor (message, { reason, cause } = {}) {
    super(message, { cause })
    /** @type {string | undefined} how the access was lost */
    this.reason = reason
  }
}
AccessLostError.prototype.name = 'BaseApi.AccessLostError'

/**
 * An answer YoLeo does not understand: the cloud changed (SH-8). The user sees
 * YoLeo's own error, with the support link (F4).
 */
export class ProtocolError extends CloudError {}
ProtocolError.prototype.name = 'BaseApi.ProtocolError'

/** The cloud refused a request and said why. */
export class CloudRejectedError extends CloudError {}
CloudRejectedError.prototype.name = 'BaseApi.CloudRejectedError'

/** The file is over the cloud's size limit (DL-18). */
export class FileTooLargeError extends CloudError {}
FileTooLargeError.prototype.name = 'BaseApi.FileTooLargeError'

/** The document is no longer in the cloud (DM-10). */
export class DocumentGoneError extends CloudError {}
DocumentGoneError.prototype.name = 'BaseApi.DocumentGoneError'

/**
 * YoLeo called the library wrongly, such as a document with an empty id: a
 * bug, whichever API is underneath. Shared by every API, so no API has its own
 * version: the base classes' own checks throw it too.
 */
export class ArgumentError extends CloudError {}
ArgumentError.prototype.name = 'BaseApi.ArgumentError'

/**
 * An API does not implement a method `BaseApi` declares: a bug. Thrown by
 * `BaseApi` itself, so no API has its own version.
 */
export class NotImplementedError extends CloudError {}
NotImplementedError.prototype.name = 'BaseApi.NotImplementedError'

/**
 * The error of a member an API has not implemented, naming its class
 * (`WebApi.Document does not implement rename()`).
 *
 * @param {object} item the instance whose class lacks the member
 * @param {string} member the member, as written in the message (`'rename()'`)
 * @returns {NotImplementedError}
 */
export function notImplemented (item, member) {
  return new NotImplementedError(`${item.constructor.name} does not implement ${member}`)
}
