import { EventFailed, EventRejected, INTERNAL_REASON } from '../../../lib/events/index.js'
import { MessagingError } from '../../../lib/messaging/index.js'

/** How long a reply takes, unless told otherwise: long enough for a view to show it is waiting (PE-1). */
const DEFAULT_REPLY_DELAY_MS = 250

/** Who replies and broadcasts: only the background does. */
const BACKGROUND = 'background'

/** @typedef {import('../../../lib/events/index.js').BaseEvent} BaseEvent */
/** @typedef {typeof import('../../../lib/events/index.js').BaseEvent} EventClass */

/**
 * An application context that answers the events a page sends the
 * background itself, in memory: what every story and spec uses, where a
 * page uses its `MessageClient`. It replies with the answer set for
 * each event, and broadcasts what it is given to publish or a
 * `MockScript`. It behaves as a `MessageClient` does: `send` never rejects,
 * and replies and broadcasts cross as messages, so a view never holds a
 * reference into what an answer built. Managers need no context to read:
 * they read the vault (`MockVault`). See docs/design/messaging.md#application-context.
 *
 * @example
 * const context = new MockApplicationContext({ sender: 'popup' })
 * context.answer(CheckConnectivity, (event) => context.replyTo(event, ConnectivityChecked, { state: 'connected' }))
 * const reply = await context.send(new CheckConnectivity({}, { sender: 'popup' }), [ConnectivityChecked]) // from the background
 */
export class MockApplicationContext {
  /** @type {import('../../../lib/events/base_event.js').EventSender} */
  #sender
  /** @type {number} */
  #replyDelayMs
  /** @type {Map<EventClass, (event: BaseEvent) => BaseEvent | Promise<BaseEvent>>} trigger class → answer */
  #answers = new Map()
  /** @type {Map<string, Set<(event: BaseEvent) => void>>} event name → handlers */
  #subscribers = new Map()
  /** @type {Set<ReturnType<typeof setTimeout>>} the timers of the steps still to come */
  #timers = new Set()

  /**
   * Builds the context with no answers: a trigger gets `EventFailed` until
   * `answer` sets one, as from a manager with no `run`.
   *
   * @param {object} options
   * @param {import('../../../lib/events/base_event.js').EventSender} options.sender the page: `'popup'`, `'sidePanel'` or `'manager'`
   * @param {number} [options.replyDelayMs] how long a reply takes
   */
  constructor ({ sender, replyDelayMs = DEFAULT_REPLY_DELAY_MS }) {
    this.#sender = sender
    this.#replyDelayMs = replyDelayMs
  }

  /** @returns {import('../../../lib/events/base_event.js').EventSender} the page, the sender of the events it sends */
  get sender () {
    return this.#sender
  }

  /**
   * Answers the event as the background would, after `replyDelayMs`. Never
   * rejects: an event that does not validate gets an `EventRejected` at
   * once, and runs no answer; no answer for its class, an answer that
   * throws or rejects, or a reply that is not one of `replies`, does not reply to the
   * event or cannot cross as a message gets an `EventFailed` (`'INTERNAL'`).
   * Both are from the page, as `MessageClient` builds them.
   *
   * @param {BaseEvent} event
   * @param {EventClass[]} replies the events the reply may be; `EventRejected` and `EventFailed` always may
   * @returns {Promise<BaseEvent>} the reply, a copy that crossed as a message, from the background
   */
  async send (event, replies) {
    if (!event.validate()) {
      return new EventRejected({ validationErrors: event.errors }, { replyTo: event.eventId, sender: this.#sender })
    }

    await this.#waitForReply()
    const reply = await this.#answerTo(event)
    const Reply = [...replies, EventRejected, EventFailed].find(Event => reply?.constructor === Event)
    if (Reply === undefined || reply.replyTo !== event.eventId) return this.#failed(event)

    const crossed = this.#crossedReply(Reply, reply)
    return crossed?.errors.length === 0 ? crossed : this.#failed(event)
  }

  /**
   * Calls `handler` with each event of the class the context broadcasts,
   * until unsubscribed.
   *
   * @param {EventClass} Event
   * @param {(event: BaseEvent) => void} handler called with a copy of each event, from the background
   * @returns {() => void} stops the handler receiving events
   */
  subscribe (Event, handler) {
    const { name } = Event.definition
    if (!this.#subscribers.has(name)) this.#subscribers.set(name, new Set())
    const handlers = this.#subscribers.get(name)
    handlers.add(handler)
    return () => handlers.delete(handler)
  }

  /**
   * Broadcasts the event to the subscribers of its class, as
   * `EventBroadcaster#publish`.
   *
   * @param {BaseEvent} event
   * @throws {MessagingError} when the event is not valid, or replies to another: a bug in the answer or the script
   */
  publish (event) {
    if (!event.validate()) throw new MessagingError(`${event} is not valid: it cannot be broadcast`)
    if (event.replyTo !== null) throw new MessagingError(`${event} is a reply: replies are never broadcast`)

    const Event = /** @type {EventClass} */ (event.constructor)
    const handlers = this.#subscribers.get(Event.definition.name) ?? new Set()
    handlers.forEach(handler => handler(crossedAs(Event, event)))
  }

  /**
   * Sets, or replaces, the answer to a trigger.
   *
   * @param {EventClass} Trigger
   * @param {(event: BaseEvent) => BaseEvent | Promise<BaseEvent>} answer gets the trigger, valid, and returns its reply,
   *   built with `replyTo`; async when it reads the vault, as the real manager does
   */
  answer (Trigger, answer) {
    this.#answers.set(Trigger, answer)
  }

  /**
   * Builds the reply to an event, from the background.
   *
   * @param {BaseEvent} event the trigger
   * @param {EventClass} Reply
   * @param {Record<string, unknown>} [fields]
   * @returns {BaseEvent}
   */
  replyTo (event, Reply, fields) {
    return new Reply(fields, { replyTo: event.eventId, sender: BACKGROUND })
  }

  /**
   * Publishes the script's steps one after the other, each at its time. The
   * steps are timers, so a script played by an answer starts once its reply
   * has been delivered.
   *
   * @param {import('./mock_script.js').MockScript} script
   */
  play (script) {
    this.#playFrom(script.steps)
  }

  /** Cancels every step still to come, of every script playing. */
  stop () {
    this.#timers.forEach(timer => clearTimeout(timer))
    this.#timers.clear()
  }

  /**
   * Publishes the first step at its time, then plays the rest.
   *
   * @param {ReadonlyArray<import('./mock_script.js').MockStep>} steps
   */
  #playFrom ([step, ...rest]) {
    if (step === undefined) return

    const timer = setTimeout(() => {
      this.#timers.delete(timer)
      // The rest first: a subscriber that throws, a bug in a view, must not cancel the steps after it
      this.#playFrom(rest)
      this.publish(step.event)
    }, step.afterMs)
    this.#timers.add(timer)
  }

  /** @returns {Promise<void>} resolves after `replyDelayMs`; at once, with none */
  async #waitForReply () {
    if (this.#replyDelayMs === 0) return
    await new Promise(resolve => setTimeout(resolve, this.#replyDelayMs))
  }

  /**
   * @param {BaseEvent} event valid
   * @returns {Promise<BaseEvent | null>} what its answer returned or resolved with; `null` when it has none, or it
   *   threw or rejected
   */
  async #answerTo (event) {
    const answer = this.#answers.get(event.constructor)
    if (answer === undefined) return null

    try {
      return await answer(event)
    } catch {
      // As a manager whose run throws: the page gets an EventFailed, not the exception
      return null
    }
  }

  /**
   * @param {EventClass} Reply
   * @param {BaseEvent} reply
   * @returns {BaseEvent | null} the reply as the page gets it; `null` when it cannot cross
   */
  #crossedReply (Reply, reply) {
    try {
      return crossedAs(Reply, reply)
    } catch {
      // A reply holding what a message cannot carry (a function): as MessageClient, an EventFailed, never a rejection
      return null
    }
  }

  /**
   * @param {BaseEvent} event
   * @returns {EventFailed} a failure in YoLeo, replying to the event, from the page
   */
  #failed (event) {
    return new EventFailed({ reason: INTERNAL_REASON }, { replyTo: event.eventId, sender: this.#sender })
  }
}

/**
 * The event as the other side of the browser gets it: through its message,
 * structured-cloned, rebuilt from the background.
 *
 * @param {EventClass} Event the event's class
 * @param {BaseEvent} event
 * @returns {BaseEvent} a copy, validated: check its `errors`
 */
function crossedAs (Event, event) {
  return Event.fromMessage(structuredClone(event.toMessage()), BACKGROUND)
}
