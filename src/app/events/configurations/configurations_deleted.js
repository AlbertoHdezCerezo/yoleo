import { BaseEvent } from '../../../lib/events/index.js'

/** The reason a configuration was not deleted: it is the default, which is never deleted (CO-1). */
export const DEFAULT_REASON = 'DEFAULT'

/** The reason a configuration was not deleted: there is none with that id. */
export const NOT_FOUND_REASON = 'NOT_FOUND'

/**
 * The reply to `DeleteConfigurations`: the ids deleted, in `succeeded`, and
 * one `{ id, reason }` in `failed` for each other one, its reason
 * `DEFAULT_REASON` or `NOT_FOUND_REASON` (SH-5).
 *
 * @example
 * deleted.succeeded // [arxiv.id]
 * deleted.failed    // [{ id: defaultId, reason: 'DEFAULT' }]
 */
export class ConfigurationsDeleted extends BaseEvent {
  static {
    this.named('configurations.deleted')
    this.field('succeeded', Array, { required: true })
    this.field('failed', Array, { required: true })
  }
}
