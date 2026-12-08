import { EventFailed, EventRejected, INTERNAL_REASON, NO_REPLY_REASON } from '../events/index.js'
import { EventBroadcaster } from './event_broadcaster.js'
import { Sender } from './sender.js'

/** How long a page waits for the reply to an event, unless told otherwise. */
const DEFAULT_TIMEOUT_MS = 60_000

/** What `kind` an event's message carries. */
const EVENT_KIND = 'event'

/** Who sent a reply, or a broadcast from YoLeo that is not one of its pages. */
const BACKGROUND = 'background'

/** @typedef {typeof import('../events/index.js').BaseEvent} EventClass */

/**
 * A page's side of the messaging: it sends an event to the background and
 * resolves with the one event that replies to it, and it subscribes to the
 * events the background or another page broadcasts, and it broadcasts the
 * events a page manager publishes. The application context of each page
 * (popup, side panel, Manager) holds one. See docs/design/messaging.md.
 *
 * @example
 * const client = new MessageClient({ runtime: browser.runtime, sender: 'popup', logger })
 * const reply = await client.send(new StartDownload({ link }, { sender: 'popup' }), [DownloadStarted, NoAccount])
 * reply instanceof DownloadStarted // or NoAccount, EventRejected, EventFailed
 *
 * const unsubscribe = client.subscribe(DownloadChanged, (event) => render(event))
 * await client.publish(new CloudStatusChanged({ state: 'connected' }, { sender: 'popup' }))
 */
export class MessageClient {
  /** @type {object} */
  #runtime
  /** @type {import('../events/base_event.js').EventSender} */
  #sender
  /** @type {number} */
  #timeoutMs
  /** @type {import('../logging/index.js').Logger} */
  #logger
  /** @type {EventBroadcaster} */
  #broadcaster

  /**
   * @param {object} options
   * @param {object} options.runtime the browser's `runtime`: its `id`, `getURL`, `sendMessage` and `onMessage`
   * @param {import('../events/base_event.js').EventSender} options.sender the page it runs in
   * @param {import('../logging/index.js').Logger} options.logger
   * @param {number} [options.timeoutMs] how long to wait for a reply; a minute, unless given
   */
  constructor ({ runtime, sender, logger, timeoutMs = DEFAULT_TIMEOUT_MS }) {
    this.#runtime = runtime
    this.#sender = sender
    this.#logger = logger
    this.#timeoutMs = timeoutMs
    this.#broadcaster = new EventBroadcaster({ runtime, logger })
  }

  /** @returns {import('../events/base_event.js').EventSender} the page it runs in, the sender of the events it sends */
  get sender () {
    return this.#sender
  }

  /**
   * Sends the event to the background and resolves with its reply. It never
   * rejects: an event that does not validate gets an `EventRejected` at once,
   * and nothing is sent; no reply (the background stopped, or the time ran
   * out) is an `EventFailed` with `'NO_REPLY'`; a reply that is not one of
   * `replies`, does not validate or replies to another event is an
   * `EventFailed` with `'INTERNAL'`.
   *
   * @param {import('../events/index.js').BaseEvent} event
   * @param {EventClass[]} replies the events the reply may be; `EventRejected` and `EventFailed` always may
   * @returns {Promise<import('../events/index.js').BaseEvent>} the reply, its `replyTo` the event's `eventId`
   */
  async send (event, replies) {
    if (!event.validate()) {
      return new EventRejected({ validationErrors: event.errors }, { replyTo: event.eventId, sender: this.#sender })
    }

    const message = await this.#replyMessageTo(event)
    if (message === undefined) {
      this.#logger.warn(`No reply came to ${event}`)
      return this.#failed(event, NO_REPLY_REASON)
    }

    // Only the background replies: sendResponse carries no sender of its own
    const reply = eventFrom(message, [...replies, EventRejected, EventFailed], BACKGROUND)
    if (reply?.replyTo === event.eventId) return reply

    this.#logger.error(`The reply to ${event} was not one it may get, or not valid`)
    return this.#failed(event, INTERNAL_REASON)
  }

  /**
   * Calls `handler` with each event of the class the background or another
   * page broadcasts, until unsubscribed. Messages of other names, replies, invalid ones and
   * messages from outside YoLeo are ignored.
   *
   * @param {EventClass} Event the class of the events to receive
   * @param {(event: import('../events/index.js').BaseEvent) => void} handler called with an instance of `Event`, valid
   * @returns {() => void} stops the handler receiving events
   */
  subscribe (Event, handler) {
    const listener = (message, browserSender) => {
      const sender = new Sender(browserSender, this.#runtime)
      if (!isBroadcastOf(Event, message, sender)) return

      const event = eventFrom(message, [Event], sender.page ?? BACKGROUND)
      if (event) handler(event)
    }
    this.#runtime.onMessage.addListener(listener)
    return () => this.#runtime.onMessage.removeListener(listener)
  }

  /**
   * Sends the event to every other open page, as `EventBroadcaster#publish`,
   * for a page manager whose work changes what other pages show. The page
   * itself does not receive it: it knows already.
   *
   * @param {import('../events/index.js').BaseEvent} event valid, and replying to none
   * @returns {Promise<void>}
   * @throws {import('./errors.js').MessagingError} when the event is not valid, or is a reply
   */
  async publish (event) {
    await this.#broadcaster.publish(event)
  }

  /**
   * @param {import('../events/index.js').BaseEvent} event
   * @returns {Promise<object | undefined>} the reply's message; `undefined` when none came in time
   */
  async #replyMessageTo (event) {
    let timer
    const timeout = new Promise(resolve => { timer = setTimeout(resolve, this.#timeoutMs) })

    try {
      return await Promise.race([this.#runtime.sendMessage(event.toMessage()), timeout])
    } catch {
      // The browser closed the channel: the background stopped before it replied
      return undefined
    } finally {
      clearTimeout(timer)
    }
  }

  /**
   * @param {import('../events/index.js').BaseEvent} event
   * @param {string} reason
   * @returns {EventFailed} a failure replying to the event, from this page
   */
  #failed (event, reason) {
    return new EventFailed({ reason }, { replyTo: event.eventId, sender: this.#sender })
  }
}

/**
 * @param {EventClass} Event
 * @param {unknown} message
 * @param {Sender} sender
 * @returns {boolean} whether the message is an event of `Event`'s, replying to none, from YoLeo
 */
function isBroadcastOf (Event, message, sender) {
  return message?.kind === EVENT_KIND &&
    message.name === Event.definition.name &&
    message.replyTo === null &&
    sender.isYoLeo
}

/**
 * @param {object} message an event as it crossed the browser
 * @param {EventClass[]} Events the classes it may be
 * @param {import('../events/base_event.js').EventSender} sender who sent it, from the browser's information
 * @returns {import('../events/index.js').BaseEvent | null} the event, rebuilt as its class; `null` when it is none
 *   of them or is not valid
 */
function eventFrom (message, Events, sender) {
  const Event = Events.find(({ definition }) => definition.name === message?.name)
  if (!Event) return null

  try {
    const event = Event.fromMessage(message, sender)
    return event.errors.length === 0 ? event : null
  } catch {
    // A field the event does not carry: not one of its messages
    return null
  }
}
