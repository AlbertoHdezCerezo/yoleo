import { BaseApi } from '../base_api/base_api.js'

/**
 * WebApi's own error of every kind BaseApi declares: the web app's API only
 * ever throws these, plus BaseApi's shared ArgumentError and
 * NotImplementedError. `error instanceof BaseApi.NetworkError` matches them
 * like any API's; `error.name` (`'WebApi.NetworkError'`) says they came from
 * the web API. See `docs/design/remarkable-cloud.md`, "WebApi".
 */

/** How an AccessLostError's `reason` says the web session is over and cannot be renewed. */
export const SIGNED_OUT = 'signed-out'

/**
 * How an AccessLostError's `reason` says the browser is signed in to another
 * reMarkable account than the one YoLeo connected (PA-7).
 */
export const ANOTHER_ACCOUNT = 'another-account'

/** No answer, a timeout or HTTP 5xx: try again later (F1). */
export class NetworkError extends BaseApi.NetworkError {}
NetworkError.prototype.name = 'WebApi.NetworkError'

/**
 * YoLeo cannot reach the account it connected, and `reason` says why:
 * - `'signed-out'`: the web session is over and cannot be renewed (three days
 *   after its last use, or the user signed out); the user signs in again at
 *   my.remarkable.com (F3, PA-5);
 * - `'another-account'`: the browser is signed in to another reMarkable
 *   account; the user signs in with the right one, or connects YoLeo again.
 */
export class AccessLostError extends BaseApi.AccessLostError {}
AccessLostError.prototype.name = 'WebApi.AccessLostError'

/** An answer YoLeo does not understand: the web app's API changed (SH-8, F4). */
export class ProtocolError extends BaseApi.ProtocolError {}
ProtocolError.prototype.name = 'WebApi.ProtocolError'

/** The API refused a request with a GraphQL error: `code` says which (`'VALIDATION_ERROR'`). */
export class CloudRejectedError extends BaseApi.CloudRejectedError {
  /**
   * @param {string} message what was refused
   * @param {{ code?: string, cause?: unknown }} [options] `code`: the GraphQL
   *   error's `extensions.code`, when it has one
   */
  constructor (message, { code, cause } = {}) {
    super(message, { cause })
    /** @type {string | undefined} the GraphQL error's code */
    this.code = code
  }
}
CloudRejectedError.prototype.name = 'WebApi.CloudRejectedError'

/**
 * The file is over the cloud's size limit (DL-18): `size` and `limit`, in
 * bytes, so the user is told both (PE-3).
 */
export class FileTooLargeError extends BaseApi.FileTooLargeError {
  /**
   * @param {string} message what was refused
   * @param {{ size?: number, limit?: number, cause?: unknown }} [options]
   *   the file's size and the cloud's limit, in bytes
   */
  constructor (message, { size, limit, cause } = {}) {
    super(message, { cause })
    /** @type {number | undefined} the file's size, in bytes */
    this.size = size
    /** @type {number | undefined} the largest file the cloud accepts, in bytes */
    this.limit = limit
  }
}
FileTooLargeError.prototype.name = 'WebApi.FileTooLargeError'

/** The document is no longer in the cloud (DM-10). */
export class DocumentGoneError extends BaseApi.DocumentGoneError {}
DocumentGoneError.prototype.name = 'WebApi.DocumentGoneError'
