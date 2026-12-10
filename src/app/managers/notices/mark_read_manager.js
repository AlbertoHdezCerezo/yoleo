import { BaseManager } from '../base_manager.js'
import { eachNotice } from './each_notice.js'

/**
 * Marks notices read: the one the reader opened or marked (UC53). It runs in
 * the page and is called directly, and tells no other page. See
 * docs/design/managers.md#the-notices-managers.
 *
 * @example
 * const outcome = await Managers.Notices.MarkRead.call([id])
 * outcome.succeeded // [id]
 */
export class MarkReadManager extends BaseManager {
  /**
   * @param {string[]} ids
   * @returns {Promise<import('../../../lib/managers/index.js').BatchOutcome>} the ids marked read, and
   *   `NOT_FOUND_REASON` for each notice that is gone
   */
  async call (ids) {
    return eachNotice(ids, notice => notice.markRead())
  }
}
