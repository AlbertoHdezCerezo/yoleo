import { BaseEvent } from '../../../lib/events/index.js'

/**
 * Asks to save a download configuration: a new website's, or the changes to
 * the default or to a website's (UC36, UC37, UC38). `configuration` is a
 * plain object with `kind`, `site`, `folderPath`, `sizeLimit` and
 * `acceptedFormats`, and the `id` of one that exists. Triggers
 * `Configurations.Save`, which replies with `ConfigurationSaved` or
 * `ConfigurationRefused`.
 *
 * @example
 * await Configurations.Save.trigger(context, { configuration: { kind: 'site', site: 'arxiv.org', folderPath: '/Papers' } })
 */
export class SaveConfiguration extends BaseEvent {
  static {
    this.named('configurations.save')
    this.field('configuration', Object, { required: true })
  }
}
