import { duplicatesIn } from '../declarations/index.js'
import { BaseManager } from './base_manager.js'

/**
 * The managers, as `scripts/registries.js` writes them in
 * `src/app/managers/index.js`: one namespace per area folder, at any depth,
 * each manager under its file's name without `_manager.js`
 * (`Managers.Downloads.Start`, `Managers.Downloads.Lanes.Run`). A manager
 * that runs in the page is a plain class, called directly; only the
 * `BaseManager`s are triggered by an event.
 *
 * @typedef {{ [name: string]: Function | ManagerNamespaces }} ManagerNamespaces
 */

// Every manager in the namespaces, at any depth: a manager is a class, anything else a namespace of more managers.
const managersIn = (namespaces) => Object.values(namespaces)
  .flatMap(member => typeof member === 'function' ? [member] : managersIn(member))

/**
 * Connects every manager to the event router, so its trigger reaches it, as
 * Stimulus connects the controllers it finds by file name. The background
 * script builds it and calls `start()` synchronously at its top level.
 * See docs/design/managers.md.
 *
 * @example
 * import * as Managers from '../app/managers/index.js'
 *
 * new Initializer({ managers: Managers, router, broadcaster, logger, services: { cloud, transfers } }).start()
 */
export class Initializer {
  /** @type {ManagerNamespaces} */
  #managers
  /** @type {import('../messaging/index.js').EventRouter} */
  #router
  /** @type {import('../messaging/index.js').EventBroadcaster} */
  #broadcaster
  /** @type {import('../logging/index.js').Logger} */
  #logger
  /** @type {import('./base_manager.js').ManagerServices} */
  #services

  /**
   * @param {object} options
   * @param {ManagerNamespaces} options.managers
   * @param {import('../messaging/index.js').EventRouter} options.router
   * @param {import('../messaging/index.js').EventBroadcaster} options.broadcaster given to every manager, to publish
   * @param {import('../logging/index.js').Logger} options.logger given to every manager
   * @param {Record<string, unknown>} [options.services] what the background shares with every manager
   *   (`cloud`, `transfers`), given to each frozen; none by default
   */
  constructor ({ managers, router, broadcaster, logger, services = {} }) {
    this.#managers = managers
    this.#router = router
    this.#broadcaster = broadcaster
    this.#logger = logger
    this.#services = Object.freeze({ ...services })
  }

  /**
   * Validates the declarations of every manager triggered by an event (a
   * `BaseManager`; the managers that run in the page are left out),
   * registers each one with the
   * router under its trigger's name, and makes the router listen, all
   * synchronously, so the message that woke the background is not lost
   * (code-quality §6). Each trigger is handled by a fresh instance of its
   * manager, given the same services.
   *
   * @throws {import('../declarations/index.js').DeclarationError} when a manager's declarations are wrong, or two
   *   managers are triggered by the same event
   */
  start () {
    const managers = managersIn(this.#managers)
      .filter(Manager => Manager.prototype instanceof BaseManager)
    managers.forEach(Manager => Manager.definition.validate())
    this.#triggersMustBeUnique(managers)

    managers.forEach(Manager => {
      this.#router.handle(Manager.definition.trigger.definition.name, (message, context) => {
        return new Manager({ broadcaster: this.#broadcaster, logger: this.#logger, services: this.#services }).handle(message, context)
      })
    })
    this.#router.listen()
  }

  /**
   * @param {Array<typeof import('./base_manager.js').BaseManager>} managers
   * @throws {import('../declarations/index.js').DeclarationError} naming the second manager with a trigger
   *   another already has, and the first
   */
  #triggersMustBeUnique (managers) {
    duplicatesIn(managers.map(({ definition }) => definition.trigger)).forEach(trigger => {
      const [first, second] = managers.filter(({ definition }) => definition.trigger === trigger)
      second.definition.raiseDslDeclarationErrorWith(`is triggered by ${trigger.name}, like ${first.definition.ownerName}`)
    })
  }
}
