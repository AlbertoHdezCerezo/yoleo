import { Logger, MemoryLogStore } from '../../lib/logging/index.js'
import { BaseApi } from '../../lib/remarkable_cloud/base_api/base_api.js'
import { ANOTHER_ACCOUNT } from '../../lib/remarkable_cloud/web_api/errors.js'
import { WebApi } from '../../lib/remarkable_cloud/web_api/web_api.js'
import { Account } from '../models/account.js'

/** @typedef {import('../../lib/remarkable_cloud/base_api/account.js').Account} RemarkableCloudAccount */

/** The context of every log the connection writes. */
const LOG_CONTEXT = Object.freeze({ area: 'cloud' })

/** Added to the logs of a page's own connection: it names the page's side only (SE-5). */
const PAGE_LOG_CONTEXT = Object.freeze({ context: 'page' })

/**
 * YoLeo's connection to the reMarkable cloud: to the account signed in to
 * reMarkable in this browser, through its cookies. The background keeps
 * one, shared by its managers and by the transfer host, so connecting costs
 * its requests once and a folder the send stage creates is one it knows; a
 * page's managers make their own with `instantiate()`. It connects on first
 * use and keeps the account; a failure is not kept.
 * `connectedRemarkableCloudAccount` validates that the signed-in account is
 * the one YoLeo is connected to, so no manager reads another library
 * (DL-15, PA-5). See docs/design/background.md, "Services".
 *
 * Ids, e-mail addresses and folder names are never logged: logs name the
 * outcome only (SE-5).
 *
 * @example
 * const cloud = new RemarkableCloudConnection({ connect: WebApi.connect, logger })
 * const remarkableCloudAccount = await cloud.connectedRemarkableCloudAccount()   // the WebApi.Account of YoLeo's account
 * const folders = await remarkableCloudAccount.fileSystem.listFolders()
 */
export class RemarkableCloudConnection {
  /**
   * A connection of the page's own, for the managers that run in the page
   * and read the cloud (Cloud.ConnectivityCheck, Folders.List). It is not
   * the background's: it does not know the folders the background just
   * created, until the cloud lists them (docs/design/managers.md, "The Cloud
   * and Folders managers").
   *
   * @returns {RemarkableCloudConnection} connecting with `WebApi.connect`, its logs kept in memory
   */
  static instantiate () {
    return new RemarkableCloudConnection({ connect: WebApi.connect, logger: new Logger({ store: new MemoryLogStore(), context: PAGE_LOG_CONTEXT }) })
  }

  /** @type {(dependencies: { logger: Logger }) => Promise<RemarkableCloudAccount>} */
  #connect
  /** @type {Logger} */
  #logger
  /** @type {Promise<RemarkableCloudAccount> | null} the browser's signed-in account, once asked for, until it fails or is disconnected */
  #remarkableCloudAccount = null

  /**
   * @param {object} dependencies
   * @param {(dependencies: { logger: Logger }) => Promise<RemarkableCloudAccount>} dependencies.connect
   *   connects to the browser's signed-in account (`WebApi.connect`)
   * @param {Logger} dependencies.logger
   */
  constructor ({ connect, logger }) {
    this.#connect = connect
    this.#logger = logger
  }

  /**
   * The browser's signed-in account, validated as the one YoLeo is connected
   * to. A kept connection to another account is dropped and made again once:
   * the user may have connected another account from a page since
   * (Account.Connect runs there). When nobody is signed in, or someone else
   * still is, YoLeo's account records that its access was lost (PA-5), the
   * kept connection is dropped, and the `AccessLostError` is thrown, so no
   * library but the connected account's is read.
   *
   * @returns {Promise<RemarkableCloudAccount>} the account YoLeo is connected to
   * @throws {import('../models/errors.js').NoAccountError} when YoLeo has no connected account (DL-15); the
   *   cloud is not called
   * @throws {import('../../lib/remarkable_cloud/base_api/errors.js').AccessLostError} with reason `'signed-out'`
   *   when nobody is signed in, or `'another-account'` when the signed-in account is not YoLeo's
   * @throws {import('../../lib/remarkable_cloud/base_api/errors.js').CloudError} any other error from connecting
   */
  async connectedRemarkableCloudAccount () {
    const yoleoAccount = await Account.connected()
    try {
      return await this.#browserSignedInAccountMatching(yoleoAccount)
    } catch (error) {
      await this.#recordLostAccess(yoleoAccount, error)
      throw error
    }
  }

  /**
   * Checks that YoLeo still reaches the account it is connected to, and that
   * the cloud still answers the way YoLeo reads it (UC45, SH-8): the
   * account's `checkConnectivity()` reads the signed-in user again, so a
   * kept account is not trusted after the browser signed in to another one
   * or out (#140). A lost access is recorded as
   * `connectedRemarkableCloudAccount` records it (PA-5), whether connecting
   * or the check found it. The transfer host calls it before every send, and
   * uses the account it gives.
   *
   * @returns {Promise<RemarkableCloudAccount>} the account YoLeo is connected to, still signed in
   * @throws {import('../models/errors.js').NoAccountError} when YoLeo has no connected account (DL-15); the
   *   cloud is not called
   * @throws {import('../../lib/remarkable_cloud/base_api/errors.js').AccessLostError} when nobody is signed in,
   *   or someone else is
   * @throws {import('../../lib/remarkable_cloud/base_api/errors.js').CloudError} any other error from connecting
   *   or checking: `NetworkError`, `ProtocolError`
   */
  async checkConnectivity () {
    const yoleoAccount = await Account.connected()
    try {
      const remarkableCloudAccount = await this.#browserSignedInAccountMatching(yoleoAccount)
      await remarkableCloudAccount.checkConnectivity()
      return remarkableCloudAccount
    } catch (error) {
      await this.#recordLostAccess(yoleoAccount, error)
      throw error
    }
  }

  /**
   * The account signed in to reMarkable in this browser, whoever it is:
   * connected on first use, then kept. Two calls at once connect once. A
   * failure is not kept: the next call connects again.
   *
   * @returns {Promise<RemarkableCloudAccount>}
   * @throws {import('../../lib/remarkable_cloud/base_api/errors.js').CloudError} the cloud library's error
   *   from connecting: `AccessLostError` (`'signed-out'`) when nobody is signed in, `NetworkError`, `ProtocolError`
   */
  async #browserSignedInAccount () {
    this.#remarkableCloudAccount ??= this.#connecting()
    const connecting = this.#remarkableCloudAccount
    try {
      return await connecting
    } catch (error) {
      // Only this one: a connection made after a #disconnect() stays.
      if (this.#remarkableCloudAccount === connecting) this.#remarkableCloudAccount = null
      throw error
    }
  }

  /**
   * @param {Account} yoleoAccount YoLeo's account
   * @returns {Promise<RemarkableCloudAccount>} the browser's signed-in account, when it is YoLeo's: the kept
   *   one, or newly connected when the kept one is another account
   * @throws {import('../../lib/remarkable_cloud/base_api/errors.js').AccessLostError} with reason
   *   `'another-account'` when the newly connected one is not YoLeo's either
   */
  async #browserSignedInAccountMatching (yoleoAccount) {
    const kept = await this.#browserSignedInAccount()
    if (kept.id === yoleoAccount.cloudAccountId) return kept

    this.#disconnect()
    const remarkableCloudAccount = await this.#browserSignedInAccount()
    this.#validateIsYoleoAccount(remarkableCloudAccount, yoleoAccount)
    return remarkableCloudAccount
  }

  /** @returns {Promise<RemarkableCloudAccount>} the browser's signed-in account, newly connected */
  async #connecting () {
    try {
      const remarkableCloudAccount = await this.#connect({ logger: this.#logger })
      this.#logger.info('connected', LOG_CONTEXT)
      return remarkableCloudAccount
    } catch (error) {
      this.#logger.warn(`could not connect: ${error?.name}`, LOG_CONTEXT)
      throw error
    }
  }

  /** Drops the kept connection: the next call connects again. */
  #disconnect () {
    this.#remarkableCloudAccount = null
    this.#logger.info('disconnected', LOG_CONTEXT)
  }

  /**
   * An `AccessLostError` drops the kept connection and is recorded on YoLeo's
   * account (PA-5); any other error is left to the caller.
   *
   * @param {Account} yoleoAccount YoLeo's account
   * @param {unknown} error what connecting or the cloud threw
   * @returns {Promise<void>}
   */
  async #recordLostAccess (yoleoAccount, error) {
    if (!(error instanceof BaseApi.AccessLostError)) return

    this.#disconnect()
    this.#logger.warn(`access lost: ${error.reason}`, LOG_CONTEXT)
    await yoleoAccount.loseAccess(error.reason)
  }

  /**
   * Someone else signed in to the browser: their library would be read.
   * Neither id is logged (SE-5).
   *
   * @param {RemarkableCloudAccount} remarkableCloudAccount the browser's signed-in account
   * @param {Account} yoleoAccount YoLeo's account
   * @throws {import('../../lib/remarkable_cloud/base_api/errors.js').AccessLostError} with reason
   *   `'another-account'` when they differ
   */
  #validateIsYoleoAccount (remarkableCloudAccount, yoleoAccount) {
    if (remarkableCloudAccount.id === yoleoAccount.cloudAccountId) return

    throw new BaseApi.AccessLostError('signed in to another account', { reason: ANOTHER_ACCOUNT })
  }
}
