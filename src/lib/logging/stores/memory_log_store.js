import { BaseLogStore } from './base_log_store.js'

/** @typedef {import('../log.js').Log} Log */

/** How many logs a MemoryLogStore keeps unless told otherwise. */
const DEFAULT_LIMIT = 1000

/**
 * A log store that keeps its logs in memory, in an array. It keeps at most
 * `limit` logs and drops the oldest when full, so memory never grows without
 * bound. The logs are gone when the context that holds them stops: in the
 * background, whenever the browser stops the service worker or event page.
 *
 * Tests use it to read back what was logged.
 *
 * @example
 * const store = new MemoryLogStore({ limit: 1000 })
 * const logger = new Logger({ store })
 * logger.info('Root updated to generation 414 after 2 attempts')
 * store.list() // every registered log, oldest first
 */
export class MemoryLogStore extends BaseLogStore {
  /** @type {Log[]} */
  #logs = []

  /**
   * @param {{ limit?: number, now?: () => Date }} [options]
   *   `limit`: the most logs kept (1,000 by default); `now`: the clock, replaceable in tests
   */
  constructor ({ limit = DEFAULT_LIMIT, now } = {}) {
    super({ now })

    /** @type {number} the most logs kept */
    this.limit = limit
  }

  /** @param {Log} log */
  saveLogInStore (log) {
    this.#logs.push(log)
    if (this.#logs.length > this.limit) {
      this.#logs.splice(0, this.#logs.length - this.limit)
    }
  }

  /** @returns {Log[]} every log kept, oldest first */
  list () {
    return [...this.#logs]
  }
}
