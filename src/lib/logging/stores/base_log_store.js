import { LoggingError } from '../errors.js'

/** @typedef {import('../log.js').Log} Log */

/**
 * What every log store does. A store is where a {@link Logger} keeps its logs;
 * each store extends this class, so a logger can switch stores without any
 * logging code changing.
 *
 * Adding a log registers it, once for every store: {@link BaseLogStore#add}
 * stamps the log with the moment it was registered (`registeredAt`) and hands
 * the registered log to {@link BaseLogStore#saveLogInStore}. Each store only
 * says how it saves and lists.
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
   * Registers one log: stamps registeredAt, saves it, and returns the
   * registered log.
   *
   * @param {Log} log a log not registered yet
   * @returns {Log} a frozen copy of the log with registeredAt set
   * @throws {LoggingError} when the log was already registered, or the store does not implement saveLogInStore
   */
  add (log) {
    const registered = log.withRegisteredAt(this.now())
    this.saveLogInStore(registered)
    return registered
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
   * @returns {Log[]}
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
