import { Logger, MemoryLogStore } from '../../lib/logging/index.js'
import { BaseApi } from '../../lib/remarkable_cloud/base_api/base_api.js'
import { ANOTHER_ACCOUNT } from '../../lib/remarkable_cloud/web_api/errors.js'
import { WebApi } from '../../lib/remarkable_cloud/web_api/web_api.js'
import { Account } from '../models/account.js'

/** @typedef {import('../../lib/remarkable_cloud/base_api/account.js').Account} CloudAccount */

/** The context of every log the connection writes. */
const LOG_CONTEXT = Object.freeze({ area: 'cloud' })

/** Added to the logs of a page's own connection: it names the page's side only (SE-5). */
const PAGE_LOG_CONTEXT = Object.freeze({ context: 'page' })

/**
 * A connection to the reMarkable cloud account. The background keeps one,
 * shared by its managers and by the transfer host, so connecting costs its
 * requests once and a folder the send stage creates is one it knows; a
 * page's managers make their own with `forPage()`. It connects on first
 * use and keeps the account; a failure is not kept. `connectedAccount`
 * validates that the account is the one YoLeo is connected to, so no
 * manager reads another library (DL-15, PA-5). See
 * docs/design/background.md, "Services".
 *
 * Ids, e-mail addresses and folder names are never logged: logs name the
 * outcome only (SE-5).
 *
 * @example
 * const cloud = new CloudConnection({ connect: WebApi.connect, logger })
 * const account = await cloud.connectedAccount()   // the WebApi.Account of YoLeo's account
 * const folders = await account.fileSystem.listFolders()
 */
export class CloudConnection {
  /**
   * A connection of the page's own, for the managers that run in the page
   * and read the cloud (Cloud.ConnectivityCheck, Folders.List). It is not
   * the background's: it does not know the folders the background just
   * created, until the cloud lists them (docs/design/managers.md, "The Cloud
   * and Folders managers").
   *
   * @returns {CloudConnection} connecting with `WebApi.connect`, its logs kept in memory
   */
  static forPage () {
    return new CloudConnection({ connect: WebApi.connect, logger: new Logger({ store: new MemoryLogStore(), context: PAGE_LOG_CONTEXT }) })
  }

  /** @type {(dependencies: { logger: Logger }) => Promise<CloudAccount>} */
  #connect
  /** @type {Logger} */
  #logger
  /** @type {Promise<CloudAccount> | null} the signed-in account, once asked for, until it fails or is forgotten */
  #account = null

  /**
   * @param {object} dependencies
   * @param {(dependencies: { logger: Logger }) => Promise<CloudAccount>} dependencies.connect
   *   connects to the signed-in account (`WebApi.connect`)
   * @param {Logger} dependencies.logger
   */
  constructor ({ connect, logger }) {
    this.#connect = connect
    this.#logger = logger
  }

  /**
   * The account signed in to the cloud, whoever it is: connected on first
   * use, then kept. Two calls at once connect once. A failure is not kept:
   * the next call connects again.
   *
   * @returns {Promise<CloudAccount>}
   * @throws {import('../../lib/remarkable_cloud/base_api/errors.js').CloudError} the cloud library's error
   *   from connecting: `AccessLostError` (`'signed-out'`) when nobody is signed in, `NetworkError`, `ProtocolError`
   */
  async account () {
    this.#account ??= this.#connecting()
    const connecting = this.#account
    try {
      return await connecting
    } catch (error) {
      // Only this one: a connection made after a forget() stays.
      if (this.#account === connecting) this.#account = null
      throw error
    }
  }

  /**
   * The signed-in account, validated as the one YoLeo is connected to. A
   * kept connection to another account is dropped and made again once: the
   * user may have connected another account from a page since (Account.Connect
   * runs there). When nobody is signed in, or someone else still is, YoLeo's
   * account records that its access was lost (PA-5), the kept connection is
   * dropped, and the `AccessLostError` is thrown, so no library but the
   * connected account's is read.
   *
   * @returns {Promise<CloudAccount>} the account YoLeo is connected to
   * @throws {import('../models/errors.js').NoAccountError} when YoLeo has no connected account (DL-15); the
   *   cloud is not called
   * @throws {import('../../lib/remarkable_cloud/base_api/errors.js').AccessLostError} with reason `'signed-out'`
   *   when nobody is signed in, or `'another-account'` when the signed-in account is not YoLeo's
   * @throws {import('../../lib/remarkable_cloud/base_api/errors.js').CloudError} any other error from connecting
   */
  async connectedAccount () {
    return this.#withConnectedAccount(account => account)
  }

  /**
   * Checks that YoLeo still reaches the account it is connected to, and that
   * the cloud still answers the way YoLeo reads it (UC45, SH-8): the
   * account's `checkConnectivity()`. A lost access is recorded as
   * `connectedAccount` records it (PA-5), whether connecting or the check
   * found it.
   *
   * @returns {Promise<void>}
   * @throws {import('../models/errors.js').NoAccountError} when YoLeo has no connected account (DL-15); the
   *   cloud is not called
   * @throws {import('../../lib/remarkable_cloud/base_api/errors.js').AccessLostError} when nobody is signed in,
   *   or someone else is
   * @throws {import('../../lib/remarkable_cloud/base_api/errors.js').CloudError} any other error from connecting
   *   or checking: `NetworkError`, `ProtocolError`
   */
  async checkConnectivity () {
    await this.#withConnectedAccount(account => account.checkConnectivity())
  }

  /** Drops the kept connection: the next call connects again. */
  forget () {
    this.#account = null
    this.#logger.info('connection forgotten', LOG_CONTEXT)
  }

  /**
   * Does `work` with the account YoLeo is connected to; an `AccessLostError`
   * from connecting or from `work` drops the kept connection and is recorded
   * on YoLeo's account (PA-5).
   *
   * @template T
   * @param {(account: CloudAccount) => Promise<T> | T} work
   * @returns {Promise<T>} what `work` gives
   */
  async #withConnectedAccount (work) {
    const connected = await Account.connected()
    try {
      const account = await this.#signedInAs(connected)
      this.#validateIsTheConnectedAccount(account, connected)
      return await work(account)
    } catch (error) {
      if (error instanceof BaseApi.AccessLostError) await this.#loseAccess(connected, error)
      throw error
    }
  }

  /**
   * @param {Account} connected YoLeo's account
   * @returns {Promise<CloudAccount>} the signed-in account: the kept one when it is YoLeo's, newly connected otherwise
   */
  async #signedInAs (connected) {
    const kept = await this.account()
    if (kept.id === connected.cloudAccountId) return kept

    this.forget()
    return this.account()
  }

  /** @returns {Promise<CloudAccount>} the signed-in account, newly connected */
  async #connecting () {
    try {
      const account = await this.#connect({ logger: this.#logger })
      this.#logger.info('connected', LOG_CONTEXT)
      return account
    } catch (error) {
      this.#logger.warn(`could not connect: ${error?.name}`, LOG_CONTEXT)
      throw error
    }
  }

  /**
   * Someone else signed in to the browser: their library would be read.
   * Neither id is logged (SE-5).
   *
   * @param {CloudAccount} account the signed-in account
   * @param {Account} connected YoLeo's account
   * @throws {import('../../lib/remarkable_cloud/base_api/errors.js').AccessLostError} with reason
   *   `'another-account'` when they differ
   */
  #validateIsTheConnectedAccount (account, connected) {
    if (account.id === connected.cloudAccountId) return

    throw new BaseApi.AccessLostError('signed in to another account', { reason: ANOTHER_ACCOUNT })
  }

  /**
   * @param {Account} connected YoLeo's account
   * @param {import('../../lib/remarkable_cloud/base_api/errors.js').AccessLostError} error why the access was lost
   * @returns {Promise<void>}
   */
  async #loseAccess (connected, error) {
    this.#account = null
    this.#logger.warn(`access lost: ${error.reason}`, LOG_CONTEXT)
    await connected.loseAccess(error.reason)
  }
}
