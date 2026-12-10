import { DownloadConfiguration } from '../../models/download_configuration.js'
import { BaseManager } from '../base_manager.js'

/** What a stored configuration may change: never its kind. */
const EDITABLE_ATTRIBUTES = ['site', 'folderPath', 'sizeLimit', 'acceptedFormats']

/**
 * Saves a download configuration: a new website's (UC37), or the changes to
 * the default (UC36) or to a website's (UC38). The model holds every rule:
 * a configuration that breaks one is not saved, and its `errors` say why. It
 * runs in the page and is called directly. See
 * docs/design/managers.md#managers-that-run-in-the-page.
 *
 * @example
 * const configuration = await Managers.Configurations.Save.call({ kind: 'site', site: 'arxiv.org', folderPath: '/Papers' })
 * configuration.errors // [] when saved; [ValidationError { field: 'site', rule: 'siteIsUnique' }] when arxiv.org has one
 */
export class SaveManager extends BaseManager {
  /**
   * @param {Record<string, unknown>} values `kind`, `site`, `folderPath`, `sizeLimit` and `acceptedFormats`, and
   *   the `id` of a configuration that exists; without an `id`, a new configuration
   * @returns {Promise<DownloadConfiguration>} the configuration, saved when its `errors` are empty; nothing is
   *   saved otherwise
   * @throws {import('../../../lib/storage/index.js').RecordNotFoundError} when no configuration has the `id`: the
   *   view's list is out of date
   */
  async call ({ id, ...values }) {
    const configuration = id == null ? new DownloadConfiguration(values) : await this.#changed(id, values)
    await configuration.save()
    return configuration
  }

  /**
   * @param {string} id
   * @param {Record<string, unknown>} values
   * @returns {Promise<DownloadConfiguration>} the stored configuration with the editable values given, not saved yet
   */
  async #changed (id, values) {
    const configuration = await DownloadConfiguration.find(id)
    EDITABLE_ATTRIBUTES
      .filter(name => Object.hasOwn(values, name))
      .forEach(name => { configuration[name] = values[name] })
    return configuration
  }
}
