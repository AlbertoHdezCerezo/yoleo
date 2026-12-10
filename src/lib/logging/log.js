import { BaseModel } from '../models/index.js'
import { LoggingError } from './errors.js'

/** How important a log is, from least to most. */
export const LOG_LEVELS = Object.freeze(['debug', 'info', 'warn', 'error'])

/** @typedef {'debug' | 'info' | 'warn' | 'error'} LogLevel */

/**
 * Where a log comes from (an area, an operation, a stage): a flat object of
 * strings and numbers.
 *
 * @typedef {Record<string, string | number>} LogContext
 */

/**
 * One log line, a model: when it was logged, how important it is, what
 * happened (its text, as written) and in which context, and, when it belongs
 * to a model, which one: its *loggable*, by store and id (`loggableType`,
 * `loggableId`), as a polymorphic `hasMany` reads it. It knows nothing about
 * who writes it: the writer decides what goes in the context.
 *
 * Code rarely creates a Log itself: a {@link Logger} creates one per call and
 * hands it to its store, which registers it ({@link Log#register}). A Log is
 * built without a vault: only a `DatabaseStore` saves one.
 *
 * @example
 * const log = new Log({
 *   level: 'warn',
 *   content: 'Root update conflict: another device wrote first (attempt 1)',
 *   context: { area: 'cloud', operationId: 'op_7f2c' }
 * })
 * log.at           // now, ISO 8601
 * log.registeredAt // null until a store keeps it
 */
export class Log extends BaseModel {
  static {
    this.storedIn('logs')
    this.attribute('level', String, { required: true, in: LOG_LEVELS })
    // The text, as written: never a token, key, password or pairing code (SE-5).
    this.attribute('content', String, { required: true })
    this.attribute('context', Object)
    // ISO 8601: when it was logged, now unless given.
    this.attribute('at', String, { required: true, default: () => new Date().toISOString() })
    // ISO 8601: when a store registered it; null until then.
    this.attribute('registeredAt', String)
    // The model it belongs to: its store ('attempts') and id; null for none.
    this.attribute('loggableType', String)
    this.attribute('loggableId', String)
  }

  /**
   * Stamps when a store registered it. Stores call it when they add a log
   * (see BaseLogStore#add); a log is registered once.
   *
   * @param {Date} registeredAt the moment the store registers it
   * @throws {LoggingError} when it was already registered
   */
  register (registeredAt) {
    if (this.registeredAt !== null) throw new LoggingError(`this log was already registered at ${this.registeredAt}`)

    this.registeredAt = registeredAt.toISOString()
  }
}
