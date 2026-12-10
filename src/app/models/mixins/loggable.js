import { DatabaseStore, Log, Logger } from '../../../lib/logging/index.js'
import { PersistenceError } from '../../../lib/models/index.js'

/** Each model's logger, built once: the same instance logs to the same store. */
const LOGGERS = new WeakMap()

/**
 * What a model that holds logs declares and can do, as a Rails concern: its
 * logs, a polymorphic `hasMany` removed with it, and a logger that writes
 * them in the vault. A model includes it in its static block with
 * `include(this, Loggable)` and implements `loggerContext()`, what every log
 * it writes carries; `Attempt` is the first (DA-2, DA-4).
 *
 * @example
 * class Attempt extends BaseModel {
 *   static {
 *     this.storedIn('attempts')
 *     include(this, Loggable)
 *   }
 *
 *   loggerContext () { return { attempt: this.number } }
 * }
 *
 * attempt.logger().info('fetch: started', { stage: 'fetch' }) // a Log, saved as the attempt's, with { attempt: 1, stage: 'fetch' }
 * await attempt.logs()                                        // [Log, …], oldest first
 * await attempt.destroy()                                     // and its logs
 */
export const Loggable = {
  /**
   * Declares its logs on the model that includes it.
   *
   * @param {typeof import('../../../lib/models/index.js').BaseModel} model
   * @throws {import('../../../lib/declarations/index.js').DeclarationError} when the model does not implement
   *   `loggerContext()`
   */
  included (model) {
    if (typeof model.prototype.loggerContext !== 'function') {
      model.definition.raiseDslDeclarationErrorWith('Loggable: implement loggerContext(), the context of every log it writes')
    }
    model.hasMany('logs', { model: () => Log, as: 'loggable', order: 'at', dependent: 'destroy' })
  },

  /**
   * @returns {Logger} writes this model's logs in the vault, with its `loggerContext()`; the same one each time
   * @throws {PersistenceError} when it is not saved: with no id, its logs would belong to nothing
   */
  logger () {
    if (!LOGGERS.has(this)) {
      if (this.draft) throw new PersistenceError(`${this.constructor.definition.storeName}: a model holds logs once it is saved`)

      LOGGERS.set(this, new Logger({ store: new DatabaseStore({ loggable: this }), context: this.loggerContext() }))
    }
    return LOGGERS.get(this)
  }
}
