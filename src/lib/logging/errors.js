/**
 * Raised when the logging library is used in a way it does not support: an
 * unknown level, a log without content, a log registered twice, or a store
 * that does not implement what every store must.
 *
 * @example
 * try {
 *   new Log({ level: 'verbose', content: 'Hello' })
 * } catch (error) {
 *   error instanceof LoggingError // true
 * }
 */
export class LoggingError extends Error {
  /** @param {string} message what was wrong and how to fix it */
  constructor (message) {
    super(message)
    this.name = 'LoggingError'
  }
}
