import { BatchFailure, BatchOutcome } from '../../../lib/managers/index.js'
import { RecordNotFoundError } from '../../../lib/storage/index.js'
import { DownloadConfiguration } from '../../models/download_configuration.js'
import { DefaultDownloadConfigurationError } from '../../models/errors.js'
import { BaseManager } from '../base_manager.js'

/** Why a configuration was not deleted: it is the default, which is never deleted (CO-1). */
export const DEFAULT_REASON = 'DEFAULT'

/** Why a configuration was not deleted: there is none with that id. */
export const NOT_FOUND_REASON = 'NOT_FOUND'

/**
 * Deletes website configurations, one (UC39) or several (UC40), each in
 * turn: a failure never stops the others, and each one comes back with its
 * reason (SH-5). It runs in the page and is called directly. See
 * docs/design/managers.md#managers-that-run-in-the-page.
 *
 * @example
 * const outcome = await Managers.Configurations.Delete.call([a, b, defaultId])
 * outcome.succeeded // [a, b]
 * outcome.failed    // [BatchFailure { id: defaultId, reason: 'DEFAULT' }]
 */
export class DeleteManager extends BaseManager {
  /**
   * @param {string[]} ids
   * @returns {Promise<BatchOutcome>} the ids deleted, and why each other one was not: `DEFAULT_REASON` or
   *   `NOT_FOUND_REASON`
   */
  async call (ids) {
    // In turn, so the deletions never race each other
    const reasons = await ids.reduce(async (previous, id) => [...await previous, await this.#reasonNotDeleted(id)], Promise.resolve([]))

    return new BatchOutcome({
      succeeded: ids.filter((id, index) => reasons[index] === null),
      failed: ids.flatMap((id, index) => reasons[index] === null ? [] : [new BatchFailure({ id, reason: reasons[index] })])
    })
  }

  /**
   * Deletes the configuration with the id.
   *
   * @param {string} id
   * @returns {Promise<string | null>} why it was not deleted; `null` when it was
   */
  async #reasonNotDeleted (id) {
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
}
