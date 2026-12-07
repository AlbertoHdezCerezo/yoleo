import { BaseEvent } from '../../../lib/events/index.js'

/**
 * Asks for every download configuration, for the Configurations view
 * (UC36–UC40). Triggers `Configurations.List`, which replies with
 * `ConfigurationsListed`.
 *
 * @example
 * const listed = await Configurations.List.trigger(context, {})
 */
export class ListConfigurations extends BaseEvent {
  static {
    this.named('configurations.list')
  }
}
