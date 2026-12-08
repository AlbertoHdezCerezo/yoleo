import { Notice } from '../../models/notice.js'

/**
 * Lists the notices, for the Notices view (UC51). It runs in the page and is
 * called directly: reading needs nothing from the background. See
 * docs/design/managers.md#the-notices-managers.
 *
 * @example
 * const notices = await Managers.Notices.List.call()
 * notices // [the newest Notice, …]
 */
export class ListManager {
  /** @returns {Promise<Notice[]>} every notice, newest first */
  static async call () {
    return Notice.newestFirst()
  }
}
