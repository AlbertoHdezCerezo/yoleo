import { Notice } from '../../models/notice.js'
import { BaseManager } from '../base_manager.js'
import { eachNotice } from './each_notice.js'

/**
 * Marks every unread notice read, with no confirmation (UC65). It runs in
 * the page and is called directly, and tells no other page. See
 * docs/design/managers.md#the-notices-managers.
 *
 * @example
 * const notices = await Managers.Notices.MarkAllRead.call() // the notices that were unread, now read
 */
export class MarkAllReadManager extends BaseManager {
  /** @returns {Promise<Notice[]>} the notices it marked read */
  async call () {
    const unread = await Notice.search({ read: false })
    return eachNotice(unread.map(({ id }) => id), notice => notice.markRead())
  }
}
