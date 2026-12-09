import { extend } from '../declarations/index.js'
import { EventFailed, EventRejected, INTERNAL_REASON } from '../events/index.js'
import { ManagerError } from './errors.js'
import { ManagerDefinitionDsl } from './mixins/manager_definition_dsl.js'

/** Who the manager's replies are from: only the background replies. */
const BACKGROUND = 'background'

/** @typedef {import('../events/index.js').BaseEvent} BaseEvent */

/**
 * What the background shares with every manager, built once when it starts
 * (`startBackground`): `cloud`, the one connection to the cloud account, and
 * `transfers`, the transfer host. Frozen.
 *
 * @typedef {Readonly<Record<string, unknown>>} ManagerServices
 */

/** The services of a manager given none. */
const NO_SERVICES = Object.freeze({})

/**
 * What a page triggers a manager through: its application context, which
 * holds the page's `MessageClient` and knows which page it is.
 *
 * @typedef {object} TriggerContext
 * @property {import('../events/base_event.js').EventSender} sender the page
 * @property {(event: BaseEvent, replies: Array<typeof BaseEvent>) => Promise<BaseEvent>} send
 *   sends the event and resolves with its reply (`MessageClient#send`)
 */

/**
 * The base class of every manager: one thing YoLeo can be asked to do (start
 * a download, disconnect the account), as one endpoint, Rails-style. Its
 * `static {}` block declares, with the DSL in ManagerDefinitionDsl, the
 * event that triggers it, the events it may reply with and which exception
 * gives which reply. Pages trigger it through its static `trigger`; in the
 * background, the initialiser gives each trigger to a fresh instance's
 * `handle`, and its `run(event)` does the work through the models and
 * returns the reply. It always replies: an exception nobody expected is an
 * `EventFailed`. Importing a manager does nothing. See
 * docs/design/managers.md.
 *
 * @example
 * class StartManager extends BaseManager {
 *   static {
 *     this.triggeredBy(StartDownload)
 *     this.repliesWith(DownloadStarted, NoAccount)
 *     this.rescues(NoAccountError, NoAccount)
 *   }
 *
 *   async run (event) {
 *     const download = await Download.start({ link: event.link, name: event.name })
 *     return this.reply(DownloadStarted, { download: download.toObject() })
 *   }
 * }
 *
 * // a page
 * const reply = await StartManager.trigger(context, { link })
 * reply instanceof DownloadStarted // or NoAccount, EventRejected, EventFailed
 */
export class BaseManager {
  static {
    extend(this, ManagerDefinitionDsl)
  }

  /**
   * Triggers the manager from a page: builds its trigger with the page as
   * sender and sends it. Never rejects: fields that do not validate give an
   * `EventRejected` at once, with nothing sent, and no reply from the
   * background an `EventFailed`.
   *
   * @param {TriggerContext} context the page's application context
   * @param {Record<string, unknown>} [fields] the trigger's fields
   * @returns {Promise<BaseEvent>} the reply: one of the events the manager replies with, `EventRejected` or `EventFailed`
   * @throws {import('../declarations/index.js').DeclarationError} when the manager's declarations are wrong
   * @throws {import('../events/index.js').ArgumentError} when `fields` has one the trigger does not declare
   */
  static async trigger (context, fields) {
    const { definition } = this
    definition.validate()

    const Trigger = definition.trigger
    return context.send(new Trigger(fields, { sender: context.sender }), definition.replies)
  }

  /** @type {import('../messaging/index.js').EventBroadcaster} */
  #broadcaster
  /** @type {import('../logging/index.js').Logger} */
  #logger
  /** @type {ManagerServices} */
  #services
  /** @type {BaseEvent | null} the trigger being handled */
  #trigger = null

  /**
   * One instance handles one trigger: the initialiser builds a fresh one for
   * each, so the replies of two triggers handled at once never mix.
   *
   * @param {object} options
   * @param {import('../messaging/index.js').EventBroadcaster} options.broadcaster
   * @param {import('../logging/index.js').Logger} options.logger
   * @param {ManagerServices} [options.services] what the background shares with every manager; none by default
   * @throws {import('../declarations/index.js').DeclarationError} when the manager's declarations are wrong
   */
  constructor ({ broadcaster, logger, services = NO_SERVICES }) {
    this.#manager.definition.validate()
    this.#broadcaster = broadcaster
    this.#logger = logger
    this.#services = services
  }

  /**
   * What the background shares with every manager: `cloud` (a
   * `RemarkableCloudConnection`) and `transfers` (the `TransferHost`).
   *
   * @example
   * const remarkableCloudAccount = await this.services.cloud.connectedRemarkableCloudAccount()
   *
   * @returns {ManagerServices}
   */
  get services () {
    return this.#services
  }

  /**
   * Handles the trigger a page sent, for the event router: builds it, runs
   * the manager and returns the reply. A trigger that does not validate is
   * replied to with an `EventRejected`, without running; an exception a
   * `rescues` declares, with its reply; any other exception, or a reply that
   * does not validate, with an `EventFailed` (`'INTERNAL'`), logged as an
   * error. Logs name the manager and the events, never a payload value
   * (SE-5).
   *
   * @param {import('../events/base_event.js').EventMessage} message the trigger as it crossed the browser
   * @param {{ sender: import('../events/base_event.js').EventSender }} context the page that sent it
   * @returns {Promise<BaseEvent>} the reply, from the background, its `replyTo` the trigger's `eventId`
   * @throws {import('../events/index.js').ArgumentError} when the message carries a field the trigger does not
   *   declare; the router replies with an `EventFailed`
   */
  async handle (message, { sender }) {
    const trigger = this.#manager.definition.trigger.fromMessage(message, sender)
    this.#trigger = trigger
    if (trigger.errors.length > 0) {
      this.#logger.info(`${this.#name} rejected ${trigger}: it is not valid`)
      return new EventRejected({ validationErrors: trigger.errors }, { replyTo: trigger.eventId, sender: BACKGROUND })
    }

    const reply = await this.#replyTo(trigger)
    if (reply.validate()) return reply

    this.#logger.error(`${this.#name} replied to ${trigger} with ${reply}, which is not valid`)
    return this.#failed()
  }

  /**
   * The manager's work, done through the models. Every manager defines it.
   *
   * @param {BaseEvent} event the trigger, validated; its `sender` is the page that sent it
   * @returns {Promise<BaseEvent>} the reply, built with `reply`
   * @throws {ManagerError} when the manager does not define it
   */
  async run (event) {
    throw new ManagerError(`${this.#name} does not define run(event)`)
  }

  /**
   * Builds the reply to the trigger being handled, from the background.
   *
   * @param {typeof BaseEvent} Event one of the events the manager replies with
   * @param {Record<string, unknown>} [fields]
   * @returns {BaseEvent} the reply, not validated yet: `handle` validates it
   * @throws {ManagerError} when the manager does not declare `Event`: a bug, replied to with an `EventFailed`
   */
  reply (Event, fields) {
    if (!this.#manager.definition.mayReplyWith(Event)) {
      throw new ManagerError(`${this.#name} does not reply with ${Event.name}; declare it with this.repliesWith(${Event.name})`)
    }

    return new Event(fields, { replyTo: this.#trigger.eventId, sender: BACKGROUND })
  }

  /**
   * Sends an event to every open page, for work that changes what other
   * pages show (`EventBroadcaster#publish`).
   *
   * @param {BaseEvent} event valid, and replying to none
   * @returns {Promise<void>}
   * @throws {import('../messaging/index.js').MessagingError} when the event is not valid, or is a reply
   */
  async publish (event) {
    await this.#broadcaster.publish(event)
  }

  /**
   * @param {BaseEvent} trigger
   * @returns {Promise<BaseEvent>} what `run` returned, or the reply to what it threw
   */
  async #replyTo (trigger) {
    try {
      return await this.run(trigger)
    } catch (error) {
      return this.#replyToException(error, trigger)
    }
  }

  /**
   * @param {unknown} error what `run` threw
   * @param {BaseEvent} trigger
   * @returns {BaseEvent} the reply a `rescues` declares for it; an `EventFailed` otherwise
   */
  #replyToException (error, trigger) {
    const rescue = this.#manager.definition.rescueFor(error)
    if (!rescue) {
      // The message may quote a payload value (SE-5): only the name and where it was thrown
      this.#logger.error(`${this.#name} failed to handle ${trigger}: ${error?.name}`, { stack: framesOf(error) })
      return this.#failed()
    }

    this.#logger.info(`${this.#name} rescued ${error.name} while handling ${trigger}`)
    return this.reply(rescue.Event, rescue.fieldsFor(error))
  }

  /** @returns {EventFailed} the reply when something went wrong in YoLeo */
  #failed () {
    return new EventFailed({ reason: INTERNAL_REASON }, { replyTo: this.#trigger.eventId, sender: BACKGROUND })
  }

  /** @returns {typeof BaseManager} */
  get #manager () {
    return /** @type {typeof BaseManager} */ (this.constructor)
  }

  /** @returns {string} the manager's name, for logs */
  get #name () {
    return this.#manager.definition.ownerName
  }
}

/**
 * The stack of an exception without its message, which some engines put at
 * its top and which may quote a payload value (SE-5).
 *
 * @param {unknown} error
 * @returns {string} where it was thrown; empty when it has no stack
 */
function framesOf (error) {
  const stack = error?.stack ?? ''
  const header = String(error)
  return stack.startsWith(header) ? stack.slice(header.length).trimStart() : stack
}
