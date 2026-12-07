import { definitionDsl } from '../../declarations/index.js'
import { ManagerDefinition } from '../definition.js'

/**
 * The DSL, as a mixin of static members for a manager class: the
 * declarations a manager makes in its `static {}` block, each written into
 * the class's definition (`this.definition`). BaseManager extends itself
 * with it.
 *
 * @example
 * class StartManager extends BaseManager {
 *   static {
 *     this.triggeredBy(StartDownload)
 *     this.repliesWith(DownloadStarted, NoAccount)
 *     this.rescues(NoAccountError, NoAccount)
 *   }
 * }
 */
export const ManagerDefinitionDsl = definitionDsl(ManagerDefinition, {
  /**
   * The event that triggers the manager. Required; one per manager, and no
   * two managers share one.
   *
   * @param {typeof import('../../events/index.js').BaseEvent} Event
   */
  triggeredBy (Event) {
    this.definition.declareTrigger(Event)
  },

  /**
   * The events the manager may reply with. `EventRejected` and
   * `EventFailed` come with every manager.
   *
   * @param {...typeof import('../../events/index.js').BaseEvent} Events
   */
  repliesWith (...Events) {
    this.definition.declareReplies(Events)
  },

  /**
   * When `run` throws an `ErrorClass` (or a subclass of it), the manager
   * replies with `Event`, its fields built from the exception. Tried in
   * declaration order; `Event` must be one the manager replies with.
   *
   * @param {Function} ErrorClass
   * @param {typeof import('../../events/index.js').BaseEvent} Event
   * @param {import('../definition.js').ReplyFields} [fields] none, unless given
   */
  rescues (ErrorClass, Event, fields) {
    this.definition.declareRescue(ErrorClass, Event, fields)
  }
})
