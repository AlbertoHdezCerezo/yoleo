import { BaseManager } from '../base_manager.js'
import { eachDownload, publishChange } from './each_download.js'

/**
 * Resumes downloads that stopped (UC10, UC61): a paused one goes on from its
 * progress, an interrupted one starts again as a new attempt. A notice's
 * "Resume both" (UC35) runs it too.
 * It runs in the page and is called directly, and tells the other open
 * pages with a `DownloadChanged` for each. See
 * docs/design/managers.md#the-downloads-managers.
 *
 * @example
 * const downloads = await Managers.Downloads.Resume.call([download.id], context) // [the Download, queued again]
 */
export class ResumeManager extends BaseManager {
  /**
   * @param {string[]} ids
   * @param {import('../../context/provided_context.js').ApplicationContext} context the page's application context
   * @returns {Promise<import('../../models/download.js').Download[]>} the downloads resumed, in the order given; one
   *   that is gone, or neither paused nor interrupted, is skipped
   */
  async call (ids, context) {
    return eachDownload(ids, async download => publishChange(context, download, await download.resume()))
  }
}
