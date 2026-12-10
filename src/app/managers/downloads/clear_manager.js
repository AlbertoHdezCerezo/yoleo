import { Download } from '../../models/download.js'
import { BaseManager } from '../base_manager.js'
import { RemoveManager } from './remove_manager.js'

/**
 * Removes every finished download from the list, with its attempts, once
 * the reader confirmed it in the view (UC22); the ones under way stay, and
 * the documents stay on the reMarkable. It runs in the page and is called
 * directly, and tells the other open pages as `Downloads.Remove` does. See
 * docs/design/managers.md#the-downloads-managers.
 *
 * @example
 * const downloads = await Managers.Downloads.Clear.call(context) // the Downloads removed
 */
export class ClearManager extends BaseManager {
  /**
   * @param {import('../../context/provided_context.js').ApplicationContext} context the page's application context
   * @returns {Promise<Download[]>} the downloads it removed
   */
  async call (context) {
    const finished = await Download.finished()
    return RemoveManager.call(finished.map(({ id }) => id), context)
  }
}
