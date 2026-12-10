import { BaseManager } from '../base_manager.js'
import { eachNotice } from './each_notice.js'

/**
 * Marks notices read: the one the reader opened or marked (UC53). It runs in
 * the page and is called directly, and tells no other page. See
 * docs/design/managers.md#the-notices-managers.
 *
 * @example
 * const notices = await Managers.Notices.MarkRead.call([id]) // [the Notice, now read]
 */
export class MarkReadManager extends BaseManager {
  /**
   * @param {string[]} ids
   * @returns {Promise<import('../../models/notice.js').Notice[]>} the notices marked read; a notice that is
   *   gone is skipped
   */
  async call (ids) {
    return eachNotice(ids, notice => notice.markRead())
  }
}
