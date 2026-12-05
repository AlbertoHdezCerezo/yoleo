import { BaseModel } from '../../lib/model/index.js'
import { AccountAlreadyConnectedError, AccountStateError, NoAccountError } from './errors.js'

/** The statuses of the account in use: connected, or waiting for the user to clear it (PA-6). */
const CURRENT_STATUSES = ['connected', 'accessLost']

/** @returns {Date} */
const systemClock = () => new Date()

/**
 * The reMarkable account YoLeo is connected to, and the rules of connecting
 * and disconnecting: one account in use at a time (PA-3), the same record
 * when the same account connects again (PA-7), and the states a connection
 * goes through. It never talks to the cloud: the managers do, and tell it
 * what happened. Records are never destroyed, as the history points at them.
 * See docs/design/models.md#account.
 *
 * The e-mail address is the user's: it is never logged nor put in an error
 * message (SE-5).
 *
 * @example
 * const account = await Account.connect({ cloudAccountId: cloud.id, email: cloud.email })
 * await account.loseAccess('signed-out') // status 'accessLost'
 * await account.clear()                  // status 'disconnected': connecting is possible again
 */
export class Account extends BaseModel {
  static {
    this.storedIn('accounts')
    // The cloud's stable id for the account, the user's `sub`: the same across reconnections.
    this.attribute('cloudAccountId', String, { required: true })
    // Shown to say which account YoLeo is connected to (PA-2).
    this.attribute('email', String, { required: true })
    this.attribute('status', String, { in: ['connected', 'accessLost', 'disconnected'], default: 'connected' })
    // ISO 8601; "since when" (PA-2).
    this.attribute('connectedAt', String, { required: true })
    this.attribute('accessLostAt', String)
    this.attribute('accessLostReason', String, { in: ['signed-out', 'another-account'] })
  }

  /**
   * @returns {Promise<Account | null>} the account in use, connected or with its access lost; `null` when there is none
   */
  static async current () {
    const accounts = await Account.search()
    return accounts.find(account => CURRENT_STATUSES.includes(account.status)) ?? null
  }

  /**
   * @returns {Promise<Account>} the connected account
   * @throws {NoAccountError} when no account is connected (DL-15)
   */
  static async connected () {
    const [account] = await Account.search({ status: 'connected' })
    if (account === undefined) throw new NoAccountError('No account is connected')
    return account
  }

  /**
   * Connects the account the browser is signed in to: the record with that
   * `cloudAccountId` when there is one, so its history comes back (PA-7),
   * otherwise a new one. The e-mail address is refreshed, as it may have
   * changed since.
   *
   * @param {object} options
   * @param {string} options.cloudAccountId the cloud's id for the account, the user's `sub`
   * @param {string} options.email the account's e-mail address
   * @param {() => Date} [options.now] the clock, replaceable in tests
   * @returns {Promise<Account>} the account, saved when valid; when not, nothing is written and `errors` says why
   * @throws {AccountAlreadyConnectedError} when an account is in use, connected or with its access lost (PA-3, PA-6)
   */
  static async connect ({ cloudAccountId, email, now = systemClock }) {
    await Account.#validateNoAccountIsCurrent()

    const [known] = await Account.search({ cloudAccountId })
    const account = known ?? new Account({ cloudAccountId })
    account.email = email
    account.status = 'connected'
    account.connectedAt = now().toISOString()
    account.accessLostAt = null
    account.accessLostReason = null
    await account.save()
    return account
  }

  /** @throws {AccountAlreadyConnectedError} when an account is in use */
  static async #validateNoAccountIsCurrent () {
    const current = await Account.current()
    if (current !== null) {
      throw new AccountAlreadyConnectedError(`Account "${current.id}" is ${current.status}: no other account can connect`)
    }
  }

  /**
   * Records that reMarkable withdrew YoLeo's access to the account (PA-5).
   * It stays in use until the user clears it (PA-6).
   *
   * @param {'signed-out' | 'another-account'} reason why the access was lost, as the cloud library reports it
   * @param {object} [options]
   * @param {() => Date} [options.now] the clock, replaceable in tests
   * @returns {Promise<boolean>} whether it was valid and saved
   * @throws {AccountStateError} unless the account is connected
   */
  async loseAccess (reason, { now = systemClock } = {}) {
    this.#validateIsConnected('lose access')
    this.status = 'accessLost'
    this.accessLostAt = now().toISOString()
    this.accessLostReason = reason
    return this.save()
  }

  /**
   * Clears the connection whose access was lost, so an account can connect
   * again (PA-6). The record stays, with the time and reason it was lost.
   *
   * @returns {Promise<boolean>} whether it was valid and saved
   * @throws {AccountStateError} unless the account's access was lost
   */
  async clear () {
    this.#validateHasLostAccess('be cleared')
    this.status = 'disconnected'
    return this.save()
  }

  /**
   * Disconnects the account (PA-4). The record stays, so the history keeps
   * pointing at it.
   *
   * @returns {Promise<boolean>} whether it was valid and saved
   * @throws {AccountStateError} unless the account is connected
   */
  async disconnect () {
    this.#validateIsConnected('be disconnected')
    this.status = 'disconnected'
    return this.save()
  }

  /**
   * @param {string} move what the account is asked to do, for the message
   * @throws {AccountStateError} unless the account is connected
   */
  #validateIsConnected (move) {
    if (this.status !== 'connected') throw this.#stateError(move)
  }

  /**
   * @param {string} move what the account is asked to do, for the message
   * @throws {AccountStateError} unless the account's access was lost
   */
  #validateHasLostAccess (move) {
    if (this.status !== 'accessLost') throw this.#stateError(move)
  }

  /**
   * @param {string} move
   * @returns {AccountStateError} naming the account by id and its status, never its e-mail address (SE-5)
   */
  #stateError (move) {
    return new AccountStateError(`Account "${this.id}" is ${this.status}: it cannot ${move}`)
  }
}
