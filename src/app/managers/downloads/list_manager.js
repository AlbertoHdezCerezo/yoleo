import { Download } from '../../models/download.js'
import { BaseManager } from '../base_manager.js'

/**
 * Lists the downloads, for the Downloads section (UC12, HI-2). It runs in the
 * page and is called directly: reading the history needs nothing from the
 * background. See docs/design/managers.md#the-downloads-managers.
 *
 * @example
 * const downloads = await Managers.Downloads.List.call()
 * const attempts = await downloads[0].attempts()
 */
export class ListManager extends BaseManager {
  /** @returns {Promise<Download[]>} every download, newest first (by when it was asked for) */
  async call () {
    const downloads = await Download.search()
    return downloads.toSorted((one, other) => other.requestedAt.localeCompare(one.requestedAt))
  }
}
