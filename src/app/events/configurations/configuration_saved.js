import { BaseEvent } from '../../../lib/events/index.js'

/**
 * The reply to `SaveConfiguration` when the configuration was saved: it as
 * stored, its `toObject()` with its `id`.
 *
 * @example
 * saved.configuration // { id, kind: 'site', site: 'arxiv.org', folderPath: '/Papers', … }
 */
export class ConfigurationSaved extends BaseEvent {
  static {
    this.named('configurations.saved')
    this.field('configuration', Object, { required: true })
  }
}
