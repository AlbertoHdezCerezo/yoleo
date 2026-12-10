import { Notice } from '../../models/notice.js'
import { BaseManager } from '../base_manager.js'
import { eachNotice } from './each_notice.js'

/**
 * Removes every notice, once the reader confirmed it in the view (UC66). It
 * runs in the page and is called directly, and tells no other page. See
 * docs/design/managers.md#the-notices-managers.
 *
 * @example
 * const notices = await Managers.Notices.Clear.call() // every notice there was, now removed
 */
export class ClearManager extends BaseManager {
  /** @returns {Promise<Notice[]>} the notices it removed */
  async call () {
    const notices = await Notice.search()
    return eachNotice(notices.map(({ id }) => id), notice => notice.destroy())
  }
}
