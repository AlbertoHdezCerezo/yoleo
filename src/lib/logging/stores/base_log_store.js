import { LoggingError } from '../errors.js'

/** @typedef {import('../log.js').Log} Log */

/**
 * What every log store does. A store is where a {@link Logger} keeps its logs;
 * each store extends this class, so a logger can switch stores without any
 * logging code changing.
 *
 * Adding a log registers it, once for every store: {@link BaseLogStore#add}
 * stamps the log with the moment it was registered (`registeredAt`) and hands
 * it to {@link BaseLogStore#saveLogInStore}. Each store only says how it
 * saves and lists: in memory, or in the vault (`DatabaseStore`), which is
 * why `list()` may return a promise.
 *
 * @example
 * class ArrayLogStore extends BaseLogStore {
 *   logs = []
 *   saveLogInStore (log) { this.logs.push(log) }
 *   list () { return [...this.logs] }
 * }
 */
export class BaseLogStore {
  /** @param {{ now?: () => Date }} [options] the clock, replaceable in tests */
  constructor ({ now = () => new Date() } = {}) {
    /** @type {() => Date} */
    this.now = now
  }

  /**
   * Registers one log: stamps its registeredAt, saves it, and returns it.
   *
   * @param {Log} log a log not registered yet
   * @returns {Log} the log, with registeredAt set
   * @throws {LoggingError} when the log was already registered, or the store does not implement saveLogInStore
   */
  add (log) {
    log.register(this.now())
    this.saveLogInStore(log)
    return log
  }

  /**
   * For each store: keeps one registered log.
   *
   * @param {Log} log
   * @returns {void}
   */
  saveLogInStore (log) {
    throw notImplemented(this, 'saveLogInStore(log)')
  }

  /**
   * Every log kept, oldest first.
   *
   * @returns {Log[] | Promise<Log[]>} a promise when the store reads them from the vault
   */
  list () {
    throw notImplemented(this, 'list()')
  }
}

function notImplemented (store, method) {
  return new LoggingError(
    `${store.constructor.name} does not implement ${method}; every log store implements saveLogInStore and list`
  )
}
