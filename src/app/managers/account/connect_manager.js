import { Logger, MemoryLogStore } from '../../../lib/logging/index.js'
import { WebApi } from '../../../lib/remarkable_cloud/web_api/web_api.js'
import { CloudStatusChanged, CONNECTED } from '../../events/cloud/cloud_status_changed.js'
import { Account } from '../../models/account.js'
import { BaseManager } from '../base_manager.js'

/**
 * Connects YoLeo to the reMarkable account signed in at my.remarkable.com in
 * this browser (UC1): it asks the cloud who is signed in, and records the
 * connection, the same record when that account connected before (PA-7).
 * Then it tells the other open pages the cloud is connected. It runs in the
 * page, which waits for it: the page shares the vault with the background
 * and may reach the cloud itself (docs/design/managers.md › The Account
 * managers). No e-mail address is kept (SE-8), and no id is logged (SE-5).
 *
 * @example
 * try {
 *   const account = await Managers.Account.Connect.call(context) // the Account, connected
 * } catch (error) {
 *   // BaseApi.AccessLostError: nobody is signed in at my.remarkable.com
 *   // AccountAlreadyConnectedError: an account is in use (PA-3)
 *   // BaseApi.NetworkError: reMarkable did not answer
 * }
 */
export class ConnectManager extends BaseManager {
  /**
   * @param {import('../../context/provided_context.js').ApplicationContext} context the page's application context
   * @param {object} [options]
   * @param {typeof WebApi} [options.api] the reMarkable API to connect with: `WebApi`, unless a spec gives a
   *   `FakeApi`
   * @param {import('../../../lib/logging/index.js').Logger} [options.logger] the cloud library's logger; one of the
   *   page's own, unless given
   * @returns {Promise<Account>} the account, connected
   * @throws {import('../../../lib/remarkable_cloud/base_api/errors.js').AccessLostError} when nobody is signed in
   * @throws {import('../../models/errors.js').AccountAlreadyConnectedError} when an account is in use, connected or
   *   with its access lost (PA-3, PA-6)
   * @throws {import('../../../lib/remarkable_cloud/base_api/errors.js').CloudError} any other error from connecting:
   *   `NetworkError` when reMarkable did not answer
   */
  async call (context, { api = WebApi, logger = this.#pageLogger(context) } = {}) {
    const signedIn = await api.connect({ logger })
    const account = await Account.connect({ cloudAccountId: signedIn.id })

    await context.publish(new CloudStatusChanged({ state: CONNECTED }, { sender: context.sender }))
    return account
  }

  /**
   * @param {import('../../context/provided_context.js').ApplicationContext} context
   * @returns {Logger} a logger naming the page only (SE-5)
   */
  #pageLogger (context) {
    return new Logger({ store: new MemoryLogStore(), context: { context: context.sender } })
  }
}
