import { BaseManager } from '../base_manager.js'
import { eachNotice } from './each_notice.js'

/**
 * Removes notices, with no confirmation (UC54). It runs in the page and is
 * called directly, and tells no other page. See
 * docs/design/managers.md#the-notices-managers.
 *
 * @example
 * const outcome = await Managers.Notices.Delete.call([id])
 * outcome.succeeded // [id]
 */
export class DeleteManager extends BaseManager {
  /**
   * @param {string[]} ids
   * @returns {Promise<import('../../../lib/managers/index.js').BatchOutcome>} the ids removed, and
   *   `NOT_FOUND_REASON` for each notice that is gone
   */
  async call (ids) {
    return eachNotice(ids, notice => notice.destroy())
  }
}
