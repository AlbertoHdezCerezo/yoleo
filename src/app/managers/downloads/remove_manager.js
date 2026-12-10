import { DownloadsRemoved } from '../../events/downloads/downloads_removed.js'
import { BaseManager } from '../base_manager.js'
import { eachDownload } from './each_download.js'

/**
 * Removes finished downloads from the list, with their attempts (UC20,
 * UC21); the documents stay on the reMarkable. It runs in the page and is
 * called directly, and tells the other open pages with one
 * `DownloadsRemoved`. See docs/design/managers.md#the-downloads-managers.
 *
 * @example
 * const downloads = await Managers.Downloads.Remove.call(ids, context) // the Downloads removed
 */
export class RemoveManager extends BaseManager {
  /**
   * @param {string[]} ids
   * @param {import('../../context/provided_context.js').ApplicationContext} context the page's application context
   * @returns {Promise<import('../../models/download.js').Download[]>} the downloads removed, in the order given; one
   *   that is gone, or still under way, is skipped
   */
  async call (ids, context) {
    const removed = await eachDownload(ids, download => download.destroy())
    if (removed.length > 0) {
      await context.publish(new DownloadsRemoved({ ids: removed.map(({ id }) => id) }, { sender: context.sender }))
    }
    return removed
  }
}
