import { BaseApi } from '../base_api/base_api.js'

/**
 * EventsApi's own error of every kind it can fail with. Like WebApi's, they
 * extend BaseApi's kinds, so `error instanceof BaseApi.AccessLostError`
 * matches them like any API's, while `error.name`
 * (`'EventsApi.AccessLostError'`) says they came from listening to live
 * changes. See `docs/design/remarkable-cloud.md`, "EventsApi".
 */

/** No answer, a timeout, HTTP 5xx or a stream that broke off: listening is tried again (F1). */
export class NetworkError extends BaseApi.NetworkError {}
NetworkError.prototype.name = 'EventsApi.NetworkError'

/**
 * The web session is over and cannot be renewed: `reason` is `'signed-out'`,
 * and the user signs in again at my.remarkable.com (F3, PA-5).
 */
export class AccessLostError extends BaseApi.AccessLostError {}
AccessLostError.prototype.name = 'EventsApi.AccessLostError'

/** An answer or an event YoLeo does not understand: the web app's API changed (SH-8, F4). */
export class ProtocolError extends BaseApi.ProtocolError {}
ProtocolError.prototype.name = 'EventsApi.ProtocolError'

/**
 * The EventsApi error of the same kind as `error`, with `error` as its
 * cause, for what the shared web clients (`HttpClient`, `Session`,
 * `GraphqlClient`) throw, so no WebApi error ever leaves EventsApi. Any other
 * cloud error (a `WebApi.CloudRejectedError` from the generation's query)
 * means an answer YoLeo does not expect, so it becomes a ProtocolError.
 * EventsApi's own errors, and errors that are not the cloud's (a bug), are
 * returned as they are.
 *
 * @param {unknown} error
 * @returns {unknown}
 */
export function eventsApiErrorFrom (error) {
  if ([NetworkError, AccessLostError, ProtocolError].some((Kind) => error instanceof Kind)) return error

  if (error instanceof BaseApi.NetworkError) return new NetworkError(error.message, { cause: error })
  if (error instanceof BaseApi.AccessLostError) return new AccessLostError(error.message, { reason: error.reason, cause: error })
  if (error instanceof BaseApi.CloudError) return new ProtocolError(error.message, { cause: error })
  return error
}
