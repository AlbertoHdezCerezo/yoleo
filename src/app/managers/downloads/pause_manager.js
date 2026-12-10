import { BaseManager } from '../base_manager.js'
import { eachDownload, publishChange } from './each_download.js'

/**
 * Pauses downloads under way, keeping their progress (UC9, UC60).
 * It runs in the page and is called directly, and tells the other open
 * pages with a `DownloadChanged` for each. See
 * docs/design/managers.md#the-downloads-managers.
 *
 * @example
 * const downloads = await Managers.Downloads.Pause.call([download.id], context) // [the Download, paused]
 */
export class PauseManager extends BaseManager {
  /**
   * @param {string[]} ids
   * @param {import('../../context/provided_context.js').ApplicationContext} context the page's application context
   * @returns {Promise<import('../../models/download.js').Download[]>} the downloads paused, in the order given; one
   *   that is gone, or whose latest attempt is not queued or reading, is skipped
   */
  async call (ids, context) {
    return eachDownload(ids, async download => publishChange(context, download, await download.pause()))
  }
}
