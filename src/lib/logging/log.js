import { LoggingError } from './errors.js'

/** How important a log is, from least to most. */
export const LOG_LEVELS = Object.freeze(['debug', 'info', 'warn', 'error'])

/** @typedef {'debug' | 'info' | 'warn' | 'error'} LogLevel */

/**
 * Where a log comes from (an area, an operation, a download attempt): a flat
 * object of strings and numbers.
 *
 * @typedef {Readonly<Record<string, string | number>>} LogContext
 */

const LEVEL_LIST = `${LOG_LEVELS.slice(0, -1).join(', ')} or ${LOG_LEVELS.at(-1)}`

/**
 * One log line: when it was logged, how important it is, what happened (its
 * text, as written) and in which context. Plain data, frozen once created.
 *
 * Code rarely creates a Log itself: a {@link Logger} creates one per call and
 * hands it to its store, which registers it (see {@link Log#withRegisteredAt}).
 *
 * @example
 * const log = new Log({
 *   level: 'warn',
 *   content: 'Root update conflict: another device wrote first (attempt 1)',
 *   context: { area: 'cloud', operationId: 'op_7f2c' }
 * })
 * log.registeredAt // null until a store keeps it
 */
export class Log {
  /**
   * @param {object} attributes
   * @param {LogLevel} attributes.level one of {@link LOG_LEVELS}
   * @param {string} attributes.content the text, as written; never a token, key, password or pairing code
   * @param {Record<string, string | number>} [attributes.context] where the log comes from
   * @param {Date} [attributes.at] when it was logged; now, unless given
   * @param {Date | null} [attributes.registeredAt] when a store registered it; set by {@link Log#withRegisteredAt}
   * @throws {LoggingError} when an attribute breaks a rule above
   */
  constructor ({ level, content, context = {}, at = new Date(), registeredAt = null }) {
    if (!LOG_LEVELS.includes(level)) {
      throw new LoggingError(`level "${level}" is unknown; use ${LEVEL_LIST}`)
    }
    if (!content) {
      throw new LoggingError('a log needs its content as a non-empty string')
    }

    // Copies, so the frozen log cannot be changed through the caller's Date.
    /** @type {Date} when it was logged */
    this.at = new Date(at)
    /** @type {Date | null} when a store registered it, or null until then */
    this.registeredAt = registeredAt === null ? null : new Date(registeredAt)
    /** @type {LogLevel} */
    this.level = level
    /** @type {string} */
    this.content = content
    /** @type {LogContext} */
    this.context = Object.freeze({ ...context })

    Object.freeze(this)
  }

  /**
   * Returns a frozen copy of this log registered at the given time. Stores call
   * it when they add a log (see BaseLogStore#add); a log is registered once.
   *
   * @param {Date} registeredAt the moment the store registers the log
   * @returns {Log}
   * @throws {LoggingError} when this log was already registered
   */
  withRegisteredAt (registeredAt) {
    if (this.registeredAt !== null) {
      throw new LoggingError(`this log was already registered at ${this.registeredAt.toISOString()}`)
    }

    return new Log({
      level: this.level,
      content: this.content,
      context: this.context,
      at: this.at,
      registeredAt
    })
  }
}
