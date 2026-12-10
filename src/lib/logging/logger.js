import { LoggingError } from './errors.js'
import { Log } from './log.js'

/** @typedef {import('./stores/base_log_store.js').BaseLogStore} BaseLogStore */
/** @typedef {import('./log.js').LogLevel} LogLevel */

/**
 * Writes logs into its store, one method per level. A logger can carry context
 * that is added to every log it writes; each call can add more, and a call's
 * context wins over the logger's for the same key.
 *
 * Logging never breaks the caller's work: if the store fails to add a log, the
 * logger reports it with `console.error` (without the log's content) and
 * carries on. A log with no content is the caller's mistake, refused at once.
 *
 * The text of a log is written as is: the code that logs never puts a token,
 * key, password or pairing code in it (SE-5).
 *
 * @example
 * const store = new MemoryLogStore()
 * const logger = new Logger({ store, context: { area: 'cloud' } })
 * logger.info('Root updated to generation 414 after 2 attempts', { operationId: 'op_7f2c' })
 * // → Log { level: 'info', content: '…', context: { area: 'cloud', operationId: 'op_7f2c' } }
 */
export class Logger {
  /**
   * @param {object} options
   * @param {BaseLogStore} options.store where the logs are kept
   * @param {Record<string, string | number>} [options.context] added to every log this logger writes
   */
  constructor ({ store, context = {} }) {
    /** @type {BaseLogStore} */
    this.store = store
    /** @type {Record<string, string | number>} */
    this.context = context
  }

  /**
   * @param {string} content the text, as written
   * @param {Record<string, string | number>} [context] added to the logger's context
   */
  debug (content, context) {
    this.#sendLogToStorage('debug', content, context)
  }

  /**
   * @param {string} content the text, as written
   * @param {Record<string, string | number>} [context] added to the logger's context
   */
  info (content, context) {
    this.#sendLogToStorage('info', content, context)
  }

  /**
   * @param {string} content the text, as written
   * @param {Record<string, string | number>} [context] added to the logger's context
   */
  warn (content, context) {
    this.#sendLogToStorage('warn', content, context)
  }

  /**
   * @param {string} content the text, as written
   * @param {Record<string, string | number>} [context] added to the logger's context
   */
  error (content, context) {
    this.#sendLogToStorage('error', content, context)
  }

  /**
   * @param {LogLevel} level
   * @param {string} content
   * @param {Record<string, string | number>} [context]
   * @throws {LoggingError} when the content is empty
   */
  #sendLogToStorage (level, content, context = {}) {
    Logger.#validateContentIsPresent(content)
    const log = new Log({
      level,
      content,
      context: { ...this.context, ...context }
    })

    try {
      this.store.add(log)
    } catch (error) {
      console.error(`YoLeo logging: the log store failed to add a ${level} log; carrying on.`, error)
    }
  }

  /**
   * @param {string} content
   * @throws {LoggingError} when it is empty
   */
  static #validateContentIsPresent (content) {
    if (!content) throw new LoggingError('a log needs its content as a non-empty string')
  }
}
