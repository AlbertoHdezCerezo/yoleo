import { BaseManager } from '../base_manager.js'
import { eachNotice } from './each_notice.js'

/**
 * Removes notices, with no confirmation (UC54). It runs in the page and is
 * called directly, and tells no other page. See
 * docs/design/managers.md#the-notices-managers.
 *
 * @example
 * const notices = await Managers.Notices.Delete.call([id]) // [the Notice removed]
 */
export class DeleteManager extends BaseManager {
  /**
   * @param {string[]} ids
   * @returns {Promise<import('../../models/notice.js').Notice[]>} the notices removed; a notice that is
   *   already gone is skipped
   */
  async call (ids) {
    return eachNotice(ids, notice => notice.destroy())
  }
}
