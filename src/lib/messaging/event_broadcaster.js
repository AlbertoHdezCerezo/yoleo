import { MessagingError } from './errors.js'

/** Who broadcasts: only the background does. */
const BACKGROUND = 'background'

/**
 * The background's side of a broadcast: it sends an event (a download
 * changed) to every open YoLeo page, where each `MessageClient#subscribe`
 * to its class receives it (DL-12). Having no page open is normal.
 * See docs/design/messaging.md.
 *
 * @example
 * const broadcaster = new EventBroadcaster({ runtime: browser.runtime, logger })
 * await broadcaster.publish(new DownloadChanged({ id, status }, { sender: 'background' }))
 */
export class EventBroadcaster {
  /** @type {{ sendMessage: (message: object) => Promise<unknown> }} */
  #runtime
  /** @type {import('../logging/index.js').Logger} */
  #logger

  /**
   * @param {object} options
   * @param {{ sendMessage: (message: object) => Promise<unknown> }} options.runtime the browser's `runtime`
   * @param {import('../logging/index.js').Logger} options.logger
   */
  constructor ({ runtime, logger }) {
    this.#runtime = runtime
    this.#logger = logger
  }

  /** @returns {import('../events/base_event.js').EventSender} the background, the sender of the events it publishes */
  get sender () {
    return BACKGROUND
  }

  /**
   * Sends the event to every open page. Resolves once the browser has taken
   * it, and also when no page is open.
   *
   * @param {import('../events/index.js').BaseEvent} event
   * @returns {Promise<void>}
   * @throws {MessagingError} when the event is not valid, or replies to another: a bug in the publisher
   */
  async publish (event) {
    if (!event.validate()) throw new MessagingError(`${event} is not valid: it cannot be broadcast`)
    if (event.replyTo !== null) throw new MessagingError(`${event} is a reply: replies are never broadcast`)

    try {
      await this.#runtime.sendMessage(event.toMessage())
    } catch {
      // The browser rejects a message no page receives: with no page open, nobody needs it
      this.#logger.debug(`No YoLeo page was open to receive ${event}`)
    }
  }
}
