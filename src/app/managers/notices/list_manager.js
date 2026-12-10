import { Notice } from '../../models/notice.js'
import { BaseManager } from '../base_manager.js'

/**
 * Lists the notices, for the Notices view (UC51). It runs in the page and is
 * called directly: reading needs nothing from the background. See
 * docs/design/managers.md#the-notices-managers.
 *
 * @example
 * const notices = await Managers.Notices.List.call()
 * notices // [the newest Notice, …]
 */
export class ListManager extends BaseManager {
  /** @returns {Promise<Notice[]>} every notice, newest first */
  async call () {
    return Notice.newestFirst()
  }
}
