import { RecordNotFoundError } from '../../../lib/storage/index.js'
import { DownloadConfiguration } from '../../models/download_configuration.js'
import { DefaultDownloadConfigurationError } from '../../models/errors.js'
import { BaseManager } from '../base_manager.js'

/**
 * Deletes website configurations, one (UC39) or several (UC40), each in
 * turn. The default is never deleted (CO-1), and one that is already gone
 * is skipped: neither stops the others (SH-5). It runs in the page and is
 * called directly. See docs/design/managers.md#managers-that-run-in-the-page.
 *
 * @example
 * const deleted = await Managers.Configurations.Delete.call([a, b, defaultId])
 * deleted.map(({ id }) => id) // [a, b]: the default stays
 */
export class DeleteManager extends BaseManager {
  /**
   * @param {string[]} ids
   * @returns {Promise<DownloadConfiguration[]>} the configurations deleted, in the order given; the default and
   *   an id with no configuration are skipped
   */
  async call (ids) {
    // In turn, so the deletions never race each other
    return ids.reduce(async (previous, id) => [...await previous, ...await this.#deleted(id)], Promise.resolve([]))
  }

  /**
   * Deletes the configuration with the id.
   *
   * @param {string} id
   * @returns {Promise<DownloadConfiguration[]>} the configuration deleted; none when it is the default or is gone
   */
  async #deleted (id) {
    try {
      const configuration = await DownloadConfiguration.find(id)
      await configuration.destroy()
      return [configuration]
    } catch (error) {
      if (error instanceof DefaultDownloadConfigurationError || error instanceof RecordNotFoundError) return []
      throw error
    }
  }
}
