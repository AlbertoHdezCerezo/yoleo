import { BaseEvent } from '../../../lib/events/index.js'

const IDS = 'ids'

/**
 * Asks to delete website configurations by their ids: one (UC39) or several
 * (UC40). Triggers `Configurations.Delete`, which replies with
 * `ConfigurationsDeleted`.
 *
 * @example
 * await Configurations.Delete.trigger(context, { ids: [arxiv.id, example.id] })
 */
export class DeleteConfigurations extends BaseEvent {
  static {
    this.named('configurations.delete')
    this.field(IDS, Array, { required: true })
    this.validates('idsAreNotEmpty', { field: IDS })
  }

  /** @returns {boolean} at least one id is given; a list is the type rule's job */
  idsAreNotEmpty () {
    return !Array.isArray(this.ids) || this.ids.length > 0
  }
}
