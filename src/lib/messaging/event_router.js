import { BaseEvent, EventFailed, INTERNAL_REASON } from '../events/index.js'
import { MessagingError } from './errors.js'
import { Sender } from './sender.js'

/** What `kind` an event's message carries; messages of another kind are left to other listeners. */
const EVENT_KIND = 'event'

/** Who the replies the router builds itself are from. */
const BACKGROUND = 'background'

/**
 * Handles an event a page sent: builds it from its message (`Event.fromMessage(message, sender)`)
 * and returns the event that replies to it.
 *
 * @callback EventHandler
 * @param {import('../events/base_event.js').EventMessage} message the event as it crossed the browser
 * @param {{ sender: import('../events/base_event.js').EventSender }} context the page that sent it
 * @returns {BaseEvent | Promise<BaseEvent>} the reply: an event whose `replyTo` is the message's `eventId`
 */

/**
 * The background's side of an event and its reply: it receives the events
 * YoLeo's pages send, gives each to the handler registered for its name, and
 * sends the handler's reply back to the page that sent it. Every event gets
 * exactly one reply: when there is no handler, the sender is not one of
 * YoLeo's pages, or the handler fails, the reply is an `EventFailed`
 * (`'INTERNAL'`). Logs name the event, never its payload (SE-5).
 * See docs/design/messaging.md.
 *
 * @example
 * const router = new EventRouter({ runtime: browser.runtime, logger })
 * router.handle('downloads.start', async (message, { sender }) => replyEvent)
 * router.listen() // at the top level of the background script, synchronously
 */
export class EventRouter {
  /** @type {Map<string, EventHandler>} event name → its handler */
  #handlers = new Map()
  /** @type {object} */
  #runtime
  /** @type {import('../logging/index.js').Logger} */
  #logger

  /**
   * @param {object} options
   * @param {object} options.runtime the browser's `runtime`: its `id`, `getURL` and `onMessage`
   * @param {import('../logging/index.js').Logger} options.logger
   */
  constructor ({ runtime, logger }) {
    this.#runtime = runtime
    this.#logger = logger
  }

  /**
   * Registers the handler of the events named `name`.
   *
   * @param {string} name the event's declared name
   * @param {EventHandler} handler
   * @throws {MessagingError} when the name already has a handler
   */
  handle (name, handler) {
    if (this.#handlers.has(name)) throw new MessagingError(`"${name}" already has a handler`)

    this.#handlers.set(name, handler)
  }

  /**
   * Starts receiving the pages' events. Call it synchronously at the top
   * level of the background script, so the browser wakes the background for
   * an event (code-quality §6).
   */
  listen () {
    this.#runtime.onMessage.addListener((message, browserSender, sendResponse) => {
      if (message?.kind !== EVENT_KIND) return undefined

      this.#respond(message, new Sender(browserSender, this.#runtime), sendResponse)
        .catch(error => this.#logger.error(`Could not send the reply to ${describe(message)}: ${error.name}`))
      // Keeps the channel open until sendResponse is called
      return true
    })
  }

  /**
   * @param {import('../events/base_event.js').EventMessage} message
   * @param {Sender} sender
   * @param {(reply: import('../events/base_event.js').EventMessage) => void} sendResponse
   */
  async #respond (message, sender, sendResponse) {
    const reply = await this.#replyTo(message, sender)
    sendResponse(reply.toMessage())
  }

  /**
   * @param {import('../events/base_event.js').EventMessage} message
   * @param {Sender} sender
   * @returns {Promise<BaseEvent>} the handler's reply, or an EventFailed; never rejects
   */
  async #replyTo (message, sender) {
    const { page } = sender
    const handler = this.#handlers.get(message.name)
    if (page === null) return this.#refuse(message, 'from outside YoLeo\'s pages')
    if (!handler) return this.#refuse(message, 'with no handler')

    try {
      const reply = await handler(message, { sender: page })
      if (repliesTo(reply, message)) return reply

      this.#logger.error(`The handler of ${describe(message)} returned no valid reply to it`)
    } catch (error) {
      this.#logger.error(`The handler of ${describe(message)} failed: ${error.name}`)
    }
    return failedReplyTo(message)
  }

  /**
   * @param {import('../events/base_event.js').EventMessage} message
   * @param {string} why
   * @returns {EventFailed}
   */
  #refuse (message, why) {
    this.#logger.warn(`Refused ${describe(message)}, ${why}`)
    return failedReplyTo(message)
  }
}

/**
 * @param {unknown} reply what a handler returned
 * @param {import('../events/base_event.js').EventMessage} message the event it handled
 * @returns {boolean} whether it is a valid event replying to the message's event
 */
function repliesTo (reply, message) {
  return reply instanceof BaseEvent && reply.validate() && reply.replyTo === message.eventId
}

/**
 * @param {import('../events/base_event.js').EventMessage} message
 * @returns {EventFailed} the reply when something went wrong in YoLeo
 */
function failedReplyTo (message) {
  return new EventFailed({ reason: INTERNAL_REASON }, { replyTo: message.eventId, sender: BACKGROUND })
}

/**
 * The name and id of an event as it arrived, before it is built: its
 * payload is never logged (SE-5).
 *
 * @param {import('../events/base_event.js').EventMessage} message
 * @returns {string}
 */
function describe ({ name, eventId }) {
  return `${name} (${eventId})`
}
