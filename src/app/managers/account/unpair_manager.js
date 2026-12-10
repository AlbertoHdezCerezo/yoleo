import { CloudStatusChanged, NO_ACCESS } from '../../events/cloud/cloud_status_changed.js'
import { Account } from '../../models/account.js'
import { NoAccountError } from '../../models/errors.js'
import { BaseManager } from '../base_manager.js'

/**
 * Unpairs the account in use (UC2, UC4): disconnects it when connected
 * (PA-4), clears it when its access was lost (PA-6), so another can connect.
 * Its record stays, and so does its history. Then it tells the other open
 * pages YoLeo has no access any more. Nothing is asked of the cloud: the
 * browser's sign-in at my.remarkable.com is the user's, and stays. It runs
 * in the page, which waits for it (docs/design/managers.md › The Account
 * managers).
 *
 * @example
 * const account = await Managers.Account.Unpair.call(context) // the Account, now disconnected; NoAccountError when none
 */
export class UnpairManager extends BaseManager {
  /**
   * @param {import('../../context/provided_context.js').ApplicationContext} context the page's application context
   * @returns {Promise<Account>} the account, now disconnected
   * @throws {NoAccountError} when no account is in use
   */
  async call (context) {
    const account = await Account.current()
    if (account === null) throw new NoAccountError('No account is in use')

    if (account.status === 'accessLost') await account.clear()
    else await account.disconnect()

    await context.publish(new CloudStatusChanged({ state: NO_ACCESS }, { sender: context.sender }))
    return account
  }
}
