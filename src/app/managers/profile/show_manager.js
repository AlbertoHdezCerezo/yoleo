import { Account } from '../../models/account.js'
import { BaseManager } from '../base_manager.js'

/**
 * Gives the account in use, for the profile and the connection wizard to
 * show which state it is in and since when (PA-2, PA-5): its `status`,
 * `connectedAt`, `accessLostAt` and `accessLostReason`. It only reads a
 * record from the vault the page shares with the background, so it runs in
 * the page, with no event and no cloud call (docs/design/managers.md ›
 * Managers that run in the page).
 *
 * @example
 * const account = await Managers.Profile.Show.call() // an Account, or null when there is none
 */
export class ShowManager extends BaseManager {
  /** @returns {Promise<Account | null>} the account in use, connected or with its access lost; `null` when there is none */
  async call () {
    return Account.current()
  }
}
