import { BaseDefinition } from '../declarations/index.js'
import { BaseEvent, EventFailed, EventRejected } from '../events/index.js'

/** @typedef {typeof BaseEvent} EventClass */

/**
 * Builds a rescued reply's fields from the exception it rescues.
 *
 * @callback ReplyFields
 * @param {unknown} error the exception `run` threw
 * @returns {Record<string, unknown>}
 */

/** The replies every manager may send, without declaring them. */
const BUILT_IN_REPLIES = [EventRejected, EventFailed]

/**
 * One `rescues` declaration: the exceptions it rescues, and the reply they
 * give.
 */
class DeclaredRescue {
  /** @type {Function} */
  #ErrorClass
  /** @type {EventClass} */
  #Event
  /** @type {ReplyFields} */
  #fields

  /**
   * @param {object} options
   * @param {Function} options.ErrorClass the exceptions it rescues, its subclasses included
   * @param {EventClass} options.Event the reply they give
   * @param {ReplyFields} options.fields
   */
  constructor ({ ErrorClass, Event, fields }) {
    this.#ErrorClass = ErrorClass
    this.#Event = Event
    this.#fields = fields
    Object.freeze(this)
  }

  /** @returns {Function} the exceptions it rescues */
  get ErrorClass () {
    return this.#ErrorClass
  }

  /** @returns {EventClass} the reply the exceptions it rescues give */
  get Event () {
    return this.#Event
  }

  /**
   * @param {unknown} error
   * @returns {boolean} whether it rescues the exception: one of its class, or of a subclass
   */
  rescues (error) {
    return error instanceof this.#ErrorClass
  }

  /**
   * @param {unknown} error the exception it rescues
   * @returns {Record<string, unknown>} the reply's fields
   */
  fieldsFor (error) {
    return this.#fields(error)
  }
}

/**
 * Everything a manager declares in its static block: the event that
 * triggers it, the events it may reply with, and which exceptions of its
 * `run` give which reply. The DSL (ManagerDefinitionDsl) writes it; the
 * manager and the initialiser read it. `validate()` enforces the rules a
 * definition must follow, once.
 *
 * @example
 * const definition = new ManagerDefinition(StartManager)
 * definition.declareTrigger(StartDownload)
 * definition.declareReplies([DownloadStarted, NoAccount])
 * definition.declareRescue(NoAccountError, NoAccount)
 * definition.rescueFor(new NoAccountError()).Event // NoAccount
 */
export class ManagerDefinition extends BaseDefinition {
  /** @type {EventClass | null} */
  #trigger = null
  /** @type {EventClass[]} */
  #replies = []
  /** @type {DeclaredRescue[]} */
  #rescues = []

  /**
   * @param {Function} owner the subclass the copy belongs to
   * @returns {ManagerDefinition} a copy to add to without changing this one, not validated yet
   */
  copy (owner) {
    const copy = new ManagerDefinition(owner)
    copy.#trigger = this.#trigger
    copy.#replies = [...this.#replies]
    copy.#rescues = [...this.#rescues]
    return copy
  }

  /** @param {EventClass} Event the event that triggers the manager; declaring it again replaces it */
  declareTrigger (Event) {
    this.#trigger = Event
  }

  /** @param {EventClass[]} Events added to the events the manager may reply with */
  declareReplies (Events) {
    this.#replies.push(...Events)
  }

  /**
   * Rescues are tried in the order they are declared.
   *
   * @param {Function} ErrorClass the exceptions of `run` to rescue, its subclasses included
   * @param {EventClass} Event the reply they give
   * @param {ReplyFields} [fields] the reply's fields; none, unless given
   */
  declareRescue (ErrorClass, Event, fields = () => ({})) {
    this.#rescues.push(new DeclaredRescue({ ErrorClass, Event, fields }))
  }

  /** @returns {EventClass | null} the event that triggers the manager; `null` until declared */
  get trigger () {
    return this.#trigger
  }

  /** @returns {EventClass[]} the events the manager declares it may reply with, in declared order */
  get replies () {
    return [...this.#replies]
  }

  /**
   * @param {EventClass} Event
   * @returns {boolean} whether the manager may reply with it: one it declares, `EventRejected` or `EventFailed`
   */
  mayReplyWith (Event) {
    return [...this.#replies, ...BUILT_IN_REPLIES].includes(Event)
  }

  /**
   * @param {unknown} error what `run` threw
   * @returns {DeclaredRescue | undefined} the first declared rescue of the exception; `undefined` when none rescues it
   */
  rescueFor (error) {
    return this.#rescues.find(rescue => rescue.rescues(error))
  }

  /**
   * The rules a manager's declarations must follow, validated the first time
   * the manager is used. Validates the definition of every event it names,
   * too.
   *
   * @throws {import('../declarations/index.js').DeclarationError} naming the manager, or the event, and what is wrong
   */
  validateDeclarations () {
    this.#triggerMustBeDeclared()
    this.#eventsMustExtendBaseEvent()
    this.#rescuedRepliesMustBeDeclared()
    this.#eventsMustBeValid()
  }

  /** @returns {EventClass[]} every event the manager names: its trigger, its replies and its rescues' */
  get #events () {
    return [this.#trigger, ...this.#replies, ...this.#rescues.map(({ Event }) => Event)]
  }

  #triggerMustBeDeclared () {
    if (!this.#trigger) this.raiseDslDeclarationErrorWith('has no trigger; declare it with this.triggeredBy(Event)')
  }

  #eventsMustExtendBaseEvent () {
    this.#events
      .filter(Event => !(Event?.prototype instanceof BaseEvent))
      .forEach(Event => this.raiseDslDeclarationErrorWith(`${Event?.name ?? Event} is not an event: it must extend BaseEvent`))
  }

  // Each event raises its own DeclarationError, naming the event
  #eventsMustBeValid () {
    this.#events.forEach(Event => Event.definition.validate())
  }

  #rescuedRepliesMustBeDeclared () {
    this.#rescues
      .filter(({ Event }) => !this.mayReplyWith(Event))
      .forEach(({ ErrorClass, Event }) => {
        this.raiseDslDeclarationErrorWith(`rescues ${ErrorClass.name} with ${Event.name}, which it does not reply with; declare it with this.repliesWith(${Event.name})`)
      })
  }
}
