import { ValidationError } from '../../../lib/declarations/index.js'
import { BaseManager } from '../../../lib/managers/index.js'
import { RecordNotFoundError } from '../../../lib/storage/index.js'
import { ConfigurationRefused } from '../../events/configurations/configuration_refused.js'
import { ConfigurationSaved } from '../../events/configurations/configuration_saved.js'
import { SaveConfiguration } from '../../events/configurations/save_configuration.js'
import { DownloadConfiguration } from '../../models/download_configuration.js'

/** What a stored configuration may change: never its kind. */
const EDITABLE_ATTRIBUTES = ['site', 'folderPath', 'sizeLimit', 'acceptedFormats']

/** The rule an `id` with no stored configuration breaks: the view's list was out of date. */
const ID_EXISTS = 'exists'

/**
 * Saves a download configuration: a new website's (UC37), or the changes to
 * the default (UC36) or to a website's (UC38). The model holds every rule:
 * a configuration that breaks one is refused with the rules it broke, and
 * nothing is saved. See docs/design/managers.md#the-configurations-managers.
 *
 * @example
 * const reply = await Managers.Configurations.Save.trigger(context, { configuration: { kind: 'site', site: 'arxiv.org', folderPath: '/Papers' } })
 * reply instanceof ConfigurationSaved   // reply.configuration, with its id
 * reply instanceof ConfigurationRefused // reply.validationErrors, e.g. site / siteIsUnique
 */
export class SaveManager extends BaseManager {
  static {
    this.triggeredBy(SaveConfiguration)
    this.repliesWith(ConfigurationSaved, ConfigurationRefused)
    this.rescues(RecordNotFoundError, ConfigurationRefused, () => ({
      validationErrors: [new ValidationError({ owner: DownloadConfiguration.name, field: 'id', rule: ID_EXISTS }).toObject()]
    }))
  }

  /**
   * @param {SaveConfiguration} event
   * @returns {Promise<ConfigurationSaved | ConfigurationRefused>}
   * @throws {RecordNotFoundError} when no configuration has the `id` given; rescued as a `ConfigurationRefused`
   */
  async run ({ configuration: values }) {
    const configuration = await this.#configurationFrom(values)
    if (!(await configuration.save())) {
      return this.reply(ConfigurationRefused, { validationErrors: configuration.errors.map(error => error.toObject()) })
    }

    return this.reply(ConfigurationSaved, { configuration: configuration.toObject() })
  }

  /**
   * @param {Record<string, unknown>} values
   * @returns {Promise<DownloadConfiguration>} a new configuration without an `id`; the stored one with its editable attributes changed otherwise
   */
  async #configurationFrom ({ id, ...values }) {
    if (id == null) return new DownloadConfiguration(values)

    const configuration = await DownloadConfiguration.find(id)
    EDITABLE_ATTRIBUTES
      .filter(name => Object.hasOwn(values, name))
      .forEach(name => { configuration[name] = values[name] })
    return configuration
  }
}
