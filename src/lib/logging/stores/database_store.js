import { Log } from '../log.js'
import { BaseLogStore } from './base_log_store.js'

/**
 * A log store that saves each log in the vault, as a `Log` model, for the
 * model it belongs to (its *loggable*) when it has one: an attempt's logs
 * outlive the background that wrote them (DA-4). A model that holds logs
 * gets a logger on one through `Loggable#logger()`.
 *
 * Saving is not awaited, as a logger never waits nor fails its caller: a
 * save that fails is reported with `console.error`, by the error's name
 * only. It keeps every log, as the vault does (HI-1).
 *
 * It keeps what it is given, content and context, as every log store does:
 * what may be logged is the writer's rule (SE-5).
 *
 * @example
 * const logger = new Logger({ store: new DatabaseStore({ loggable: attempt }) })
 * logger.info('fetch: started', { stage: 'fetch' }) // a Log saved with loggableType 'attempts', loggableId attempt.id
 * await logger.store.list()                         // the attempt's logs, oldest first
 */
export class DatabaseStore extends BaseLogStore {
  /** @type {import('../../models/index.js').BaseModel | null} */
  #loggable
  /** @type {Set<Promise<void>>} the saves not finished yet, which `list()` waits for */
  #saving = new Set()

  /**
   * @param {object} [options]
   * @param {import('../../models/index.js').BaseModel | null} [options.loggable] the stored model the logs belong
   *   to; none by default
   * @param {() => Date} [options.now] the clock, replaceable in tests
   */
  constructor ({ loggable = null, now } = {}) {
    super({ now })
    this.#loggable = loggable
  }

  /**
   * Saves the log for the store's loggable, without waiting.
   *
   * @param {Log} log a registered log
   */
  saveLogInStore (log) {
    log.loggableType = this.#loggableType
    log.loggableId = this.#loggable?.id ?? null
    const saving = this.#save(log).finally(() => this.#saving.delete(saving))
    this.#saving.add(saving)
  }

  /**
   * Its loggable's logs, or those with none when it has none, once the saves
   * under way are done: oldest first by `at`. Two logged in the same
   * millisecond may come back in either order.
   *
   * @returns {Promise<Log[]>}
   */
  async list () {
    await Promise.all(this.#saving)
    const logs = await Log.search({ loggableType: this.#loggableType, loggableId: this.#loggable?.id ?? null })
    return logs.toSorted((one, other) => one.at.localeCompare(other.at))
  }

  /** @returns {string | null} the loggable's store, which minification does not rename */
  get #loggableType () {
    return this.#loggable?.constructor.definition.storeName ?? null
  }

  /**
   * Saves the log, reporting a failure instead of throwing it: it cannot be
   * logged through the logger it belongs to.
   *
   * @param {Log} log
   * @returns {Promise<void>} never rejects
   */
  async #save (log) {
    try {
      if (!await log.save()) {
        const rules = log.errors.map(({ field, rule }) => `${field} ${rule}`).join(', ')
        console.error(`YoLeo logging: a ${log.level} log was refused (${rules}); carrying on.`)
      }
    } catch (error) {
      console.error(`YoLeo logging: could not keep a ${log.level} log (${error.name}); carrying on.`)
    }
  }
}
