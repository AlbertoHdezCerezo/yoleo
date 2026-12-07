import { BaseManager } from '../../../lib/managers/index.js'
import { ConfigurationsListed } from '../../events/configurations/configurations_listed.js'
import { ListConfigurations } from '../../events/configurations/list_configurations.js'
import { DownloadConfiguration } from '../../models/download_configuration.js'

/**
 * Lists the download configurations for the Configurations view: the
 * default first, created if it does not exist yet (CO-1), then every
 * website's by name. See docs/design/managers.md#the-configurations-managers.
 *
 * @example
 * const listed = await Managers.Configurations.List.trigger(context, {})
 * listed.configurations // [default, …sites], each as toObject() with its id
 */
export class ListManager extends BaseManager {
  static {
    this.triggeredBy(ListConfigurations)
    this.repliesWith(ConfigurationsListed)
  }

  /**
   * @param {ListConfigurations} event
   * @returns {Promise<ConfigurationsListed>}
   */
  async run (event) {
    const configurations = [await DownloadConfiguration.default(), ...await DownloadConfiguration.sites()]
    return this.reply(ConfigurationsListed, { configurations: configurations.map(configuration => configuration.toObject()) })
  }
}
