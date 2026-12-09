import { extend } from '../declarations/index.js'
import { ArgumentError } from './errors.js'
import { EventDefinitionDsl } from './mixins/event_definition_dsl.js'

/** What `toMessage()` puts in `kind`, telling an event from other messages. */
const MESSAGE_KIND = 'event'

/**
 * Where an event was sent from: `'popup'`, `'sidePanel'`, `'manager'` or `'background'`.
 *
 * @typedef {string} EventSender
 */

/**
 * The plain data an event becomes to cross the browser (structured clone).
 *
 * @typedef {object} EventMessage
 * @property {'event'} kind
 * @property {string} name the event's declared name
 * @property {string} eventId the event's own id
 * @property {string | null} replyTo the `eventId` of the event it replies to
 * @property {EventSender} sender
 * @property {string} sentAt ISO 8601 time
 * @property {Record<string, unknown>} payload the declared fields by name
 */

/**
 * The base class of every event YoLeo sends between its pages and its
 * background. Its `static {}` block declares the event's name, its payload
 * fields and its own rules, with the DSL in EventDefinitionDsl. An instance
 * is read-only: an event says what happened, it does not change. Its context
 * (its id, the event it replies to, who sent it and when) is set by YoLeo,
 * never taken from the payload. A reply is an ordinary event whose `replyTo`
 * is the `eventId` of the event it replies to. See docs/design/events.md.
 *
 * @example
 * class DownloadChanged extends BaseEvent {
 *   static {
 *     this.named('download.changed')
 *     this.field('id', String, { required: true })
 *     this.field('status', String, { required: true, in: ['queued', 'running:fetch', 'succeeded'] })
 *     this.field('percent', Number)
 *     this.validates('percentOnlyWhileRunning')
 *   }
 *
 *   percentOnlyWhileRunning (errors) {
 *     if (this.percent !== null && !this.status?.startsWith('running:')) errors.add('percent', 'percentOnlyWhileRunning')
 *   }
 * }
 *
 * const event = new DownloadChanged({ id: 'd1', status: 'running:fetch' }, { sender: 'background' })
 * event.validate()  // true
 * event.toMessage() // { kind: 'event', name: 'download.changed', eventId: 'e7c1…', replyTo: null, sender: 'background', … }
 */
export class BaseEvent {
  static {
    extend(this, EventDefinitionDsl)
  }

  /**
   * Builds the event back from the message `toMessage()` returned, on the
   * other side of the browser, keeping its `eventId` and `replyTo`, and
   * validates it: check `validate()`'s result in `errors`.
   *
   * @param {EventMessage} message
   * @param {EventSender} sender who sent it, from the browser's own sender information; never read from the message
   * @returns {BaseEvent} an instance of the class it is called on, validated
   * @throws {ArgumentError} when the message is for another event, or its payload has a field the event does not declare
   */
  static fromMessage ({ name, eventId, replyTo, sentAt, payload }, sender) {
    if (name !== this.definition.name) {
      throw new ArgumentError(`${this.name}: the message is for "${name}", not "${this.definition.name}"`)
    }

    const event = new this(payload, { eventId, replyTo, sender, sentAt })
    event.validate()
    return event
  }

  /**
   * Follows the events of this class the background broadcasts, through a
   * page's application context: the twin of `BaseManager.trigger`.
   *
   * @example
   * const unsubscribe = DownloadChanged.subscribe(context, (event) => show(event.download))
   *
   * @param {{ subscribe: (Event: typeof BaseEvent, handler: (event: BaseEvent) => void) => () => void }} context
   *   the page's application context
   * @param {(event: BaseEvent) => void} handler called with each event of this class, valid
   * @returns {() => void} stops the handler receiving events
   */
  static subscribe (context, handler) {
    return context.subscribe(this, handler)
  }

  /** @type {Map<string, unknown>} field name → value */
  #values = new Map()
  /** @type {string} */
  #eventId
  /** @type {string | null} */
  #replyTo
  /** @type {EventSender} */
  #sender
  /** @type {string} */
  #sentAt
  /** @type {import('../declarations/index.js').ValidationError[]} */
  #errors = []

  /**
   * Sets each declared field from `fields`, its default otherwise, each
   * through the field's normaliser, if it declares one, and freezes the event. The fields are not validated: call `validate()`.
   *
   * @param {Record<string, unknown>} [fields]
   * @param {object} [context] set by YoLeo, never taken from the payload
   * @param {string} [context.eventId] the event's own id; a fresh one, without it
   * @param {string | null} [context.replyTo] the `eventId` of the event it replies to
   * @param {EventSender} [context.sender] where it was sent from
   * @param {string} [context.sentAt] ISO 8601 time; now, without it
   * @throws {import('../declarations/index.js').DeclarationError} the first time the event is used, when its definition is wrong
   * @throws {ArgumentError} when `fields` has a key the event does not declare
   */
  constructor (fields = {}, { eventId = crypto.randomUUID(), replyTo = null, sender, sentAt = new Date().toISOString() } = {}) {
    const { definition } = this.#event
    definition.validate()
    this.#keysMustBeFields(fields)

    this.#eventId = eventId
    this.#replyTo = replyTo
    this.#sender = sender
    this.#sentAt = sentAt
    definition.fieldDeclarations.forEach(field => {
      const { name } = field
      this.#values.set(name, field.initialValueFrom(fields))
      Object.defineProperty(this, name, { get: () => this.#values.get(name), enumerable: true })
    })
    Object.freeze(this)
  }

  /** @returns {string} the event's own id */
  get eventId () {
    return this.#eventId
  }

  /** @returns {string | null} the `eventId` of the event this one replies to; `null` when it replies to none */
  get replyTo () {
    return this.#replyTo
  }

  /** @returns {EventSender} where the event was sent from */
  get sender () {
    return this.#sender
  }

  /** @returns {string} when the event was sent, ISO 8601 */
  get sentAt () {
    return this.#sentAt
  }

  /**
   * Validates the fields, filling `errors`.
   *
   * @returns {boolean} whether the fields break no rule
   */
  validate () {
    this.#errors = this.#event.definition.errorsFor(this)
    return this.#errors.length === 0
  }

  /** @returns {import('../declarations/index.js').ValidationError[]} the rules the fields broke at the last `validate()`, in order */
  get errors () {
    return this.#errors
  }

  /** @returns {Record<string, unknown>} the declared fields, by name, as a plain object */
  get payload () {
    return Object.fromEntries(this.#values)
  }

  /** @returns {EventMessage} the plain data that crosses the browser */
  toMessage () {
    return {
      kind: MESSAGE_KIND,
      name: this.#event.definition.name,
      eventId: this.#eventId,
      replyTo: this.#replyTo,
      sender: this.#sender,
      sentAt: this.#sentAt,
      payload: this.payload
    }
  }

  /** @returns {string} the name, the ids and the sender, for logs; never the payload (SE-5) */
  toString () {
    const reply = this.#replyTo === null ? '' : `, in reply to ${this.#replyTo}`
    return `${this.#event.definition.name} (${this.#eventId}${reply}, from ${this.#sender})`
  }

  /** @returns {typeof BaseEvent} */
  get #event () {
    return /** @type {typeof BaseEvent} */ (this.constructor)
  }

  /**
   * @param {Record<string, unknown>} fields
   * @throws {ArgumentError} naming the first key the event does not declare
   */
  #keysMustBeFields (fields) {
    Object.keys(fields)
      .filter(key => !this.#event.definition.declaresField(key))
      .forEach(key => { throw new ArgumentError(`${this.#event.name}: "${key}" is not one of its fields`) })
  }
}
