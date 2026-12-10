import { Notice } from '../../models/notice.js'
import { BaseManager } from '../base_manager.js'
import { eachNotice } from './each_notice.js'

/**
 * Marks every unread notice read, with no confirmation (UC65). It runs in
 * the page and is called directly, and tells no other page. See
 * docs/design/managers.md#the-notices-managers.
 *
 * @example
 * const outcome = await Managers.Notices.MarkAllRead.call()
 * outcome.succeeded // the ids of the notices that were unread
 */
export class MarkAllReadManager extends BaseManager {
  /** @returns {Promise<import('../../../lib/managers/index.js').BatchOutcome>} the ids of the notices it marked read */
  async call () {
    const unread = await Notice.search({ read: false })
    return eachNotice(unread.map(({ id }) => id), notice => notice.markRead())
  }
}
