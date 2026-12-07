import { BaseManager } from '../../../lib/managers/index.js'
import { RecordNotFoundError } from '../../../lib/storage/index.js'
import { ConfigurationsDeleted, DEFAULT_REASON, NOT_FOUND_REASON } from '../../events/configurations/configurations_deleted.js'
import { DeleteConfigurations } from '../../events/configurations/delete_configurations.js'
import { DownloadConfiguration } from '../../models/download_configuration.js'
import { DefaultDownloadConfigurationError } from '../../models/errors.js'

/**
 * Deletes website configurations, one (UC39) or several (UC40), each in
 * turn: a failure never stops the others, and each one is reported with its
 * reason (SH-5). The default is never deleted (CO-1). See
 * docs/design/managers.md#the-configurations-managers.
 *
 * @example
 * const deleted = await Managers.Configurations.Delete.trigger(context, { ids: [a, b, defaultId] })
 * deleted.succeeded // [a, b]
 * deleted.failed    // [{ id: defaultId, reason: 'DEFAULT' }]
 */
export class DeleteManager extends BaseManager {
  static {
    this.triggeredBy(DeleteConfigurations)
    this.repliesWith(ConfigurationsDeleted)
  }

  /**
   * @param {DeleteConfigurations} event
   * @returns {Promise<ConfigurationsDeleted>}
   */
  async run ({ ids }) {
    // In turn, so the deletions never race each other
    const reasons = await ids.reduce(async (previous, id) => [...await previous, await reasonNotDeleted(id)], Promise.resolve([]))

    return this.reply(ConfigurationsDeleted, {
      succeeded: ids.filter((id, index) => reasons[index] === null),
      failed: ids.flatMap((id, index) => reasons[index] === null ? [] : [{ id, reason: reasons[index] }])
    })
  }
}

/**
 * Deletes the configuration with the id.
 *
 * @param {string} id
 * @returns {Promise<string | null>} why it was not deleted, `DEFAULT_REASON` or `NOT_FOUND_REASON`; `null` when it was
 */
async function reasonNotDeleted (id) {
  try {
    const configuration = await DownloadConfiguration.find(id)
    await configuration.destroy()
    return null
  } catch (error) {
    if (error instanceof DefaultDownloadConfigurationError) return DEFAULT_REASON
    if (error instanceof RecordNotFoundError) return NOT_FOUND_REASON
    throw error
  }
}
