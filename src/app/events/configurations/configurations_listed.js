import { BaseEvent } from '../../../lib/events/index.js'

/**
 * The reply to `ListConfigurations`: every download configuration, the
 * default first, then the websites' by name, each as its `toObject()` with
 * its `id`.
 *
 * @example
 * listed.configurations // [{ id, kind: 'default', folderPath: '/YoLeo', … }, { id, kind: 'site', site: 'arxiv.org', … }]
 */
export class ConfigurationsListed extends BaseEvent {
  static {
    this.named('configurations.listed')
    this.field('configurations', Array, { required: true })
  }
}
