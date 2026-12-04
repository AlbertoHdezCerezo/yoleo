import { AccessLostError, NetworkError, ProtocolError } from './errors.js'
import { EventsListener } from './listener.js'

/** @typedef {import('../../logging/logger.js').Logger} Logger */
/** @typedef {import('./library_change.js').LibraryChange} LibraryChange */

/**
 * Live changes to the user's reMarkable library, through the web API's
 * server-sent events: while YoLeo listens, it is told that something changed
 * in the library, and which items the cloud says changed (DM-11, UC32). Only
 * the web API has this channel, so it is not part of BaseApi. See
 * `docs/design/remarkable-cloud.md`, "EventsApi", and PROTOCOL.md, "Events".
 *
 * **An event is a hint**, "check again, probably these items", never a full
 * account: the cloud merges changes close together into one event or sends
 * none for some, each stream address works only once, and the stream can end
 * at any time. So the listener reconnects on its own with a new address, and
 * when the library's generation grew while it was not listening, it reports
 * a change that is not `complete`, with no ids: check everything. The
 * reliable answer stays re-reading YoLeo's own documents by id.
 *
 * @example
 * const listener = await EventsApi.listen({
 *   logger,
 *   onChange: (change) => {
 *     change.generation   // the library's generation after the change
 *     change.changedIds   // created, renamed, moved or trashed
 *     change.deletedIds   // deleted for good
 *     change.complete     // false: changes may have been missed, check everything
 *   },
 *   onError: (error) => … // EventsApi.AccessLostError or ProtocolError: listening has stopped
 * })
 * await listener.close()
 */
export class EventsApi {
  static name = 'EventsApi'

  static NetworkError = NetworkError
  static AccessLostError = AccessLostError
  static ProtocolError = ProtocolError

  /**
   * Starts listening to the library's changes with the browser's web login,
   * until the listener is closed or listening stops for good. Network
   * failures are retried and logged, and never reach `onError`.
   *
   * @param {object} options
   * @param {Logger} options.logger
   * @param {typeof fetch} [options.fetch] only for tests, to answer the
   *   requests; YoLeo never passes it, and the browser's own is used
   * @param {(change: LibraryChange) => void} options.onChange called with each change
   * @param {(error: AccessLostError | ProtocolError) => void} options.onError
   *   called once when listening stops on its own: signed out for good
   *   (`AccessLostError`, the user signs in again at my.remarkable.com) or an
   *   answer YoLeo does not understand (`ProtocolError`)
   * @returns {Promise<EventsListener>} the listener, already started; `close()` stops it
   */
  static async listen ({ logger, fetch = globalThis.fetch, onChange, onError }) {
    const listener = new EventsListener({ logger, fetch, onChange, onError })
    listener.start()
    return listener
  }
}
