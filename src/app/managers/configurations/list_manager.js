import { DownloadConfiguration } from '../../models/download_configuration.js'
import { BaseManager } from '../base_manager.js'

/**
 * Lists the download configurations, for the Configurations view (UC36–UC40).
 * It runs in the page and is called directly: reading needs nothing from the
 * background. See docs/design/managers.md#managers-that-run-in-the-page.
 *
 * @example
 * const configurations = await Managers.Configurations.List.call()
 * configurations // [the default, …the websites' by name]
 */
export class ListManager extends BaseManager {
  /**
   * @returns {Promise<DownloadConfiguration[]>} the default first, created if it does not exist yet (CO-1), then
   *   every website's configuration by the website's name
   */
  async call () {
    return [await DownloadConfiguration.default(), ...await DownloadConfiguration.sites()]
  }
}
