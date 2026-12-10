import { BaseManager } from '../base_manager.js'
import { eachDownload, publishChange } from './each_download.js'

/**
 * Cancels downloads not finished yet (UC11, UC62): each ends as cancelled,
 * and may be downloaded again.
 * It runs in the page and is called directly, and tells the other open
 * pages with a `DownloadChanged` for each. See
 * docs/design/managers.md#the-downloads-managers.
 *
 * @example
 * const downloads = await Managers.Downloads.Cancel.call([download.id], context) // [the Download, cancelled]
 */
export class CancelManager extends BaseManager {
  /**
   * @param {string[]} ids
   * @param {import('../../context/provided_context.js').ApplicationContext} context the page's application context
   * @returns {Promise<import('../../models/download.js').Download[]>} the downloads cancelled, in the order given; one
   *   that is gone, or whose latest attempt is sending or finished, is skipped
   */
  async call (ids, context) {
    return eachDownload(ids, async download => publishChange(context, download, await download.cancel()))
  }
}
