import { BaseManager } from '../base_manager.js'
import { eachDownload, publishChange } from './each_download.js'

/**
 * Downloads again, each as a new attempt with the destination and name used
 * last time (UC18, UC19): a failed notice's "Try again", among others. With
 * no account connected the new attempt fails at once (DL-15).
 * It runs in the page and is called directly, and tells the other open
 * pages with a `DownloadChanged` for each. See
 * docs/design/managers.md#the-downloads-managers.
 *
 * @example
 * const downloads = await Managers.Downloads.Restart.call([download.id], context) // [the Download, with a new attempt]
 */
export class RestartManager extends BaseManager {
  /**
   * @param {string[]} ids
   * @param {import('../../context/provided_context.js').ApplicationContext} context the page's application context
   * @returns {Promise<import('../../models/download.js').Download[]>} the downloads with a new attempt, in the order given; one
   *   that is gone, or under way, or failed for a reason a new attempt can't help (SH-2), is skipped
   */
  async call (ids, context) {
    return eachDownload(ids, async download => publishChange(context, download, await download.downloadAgain()))
  }
}
