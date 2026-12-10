import { BaseEvent } from '../../../lib/events/index.js'

/**
 * Tells every open page that downloads left the list, with their attempts:
 * a removed download has no state for a `DownloadChanged` to carry, so each
 * page drops its rows and closes its details.
 *
 * @example
 * DownloadsRemoved.subscribe(context, ({ ids }) => this.drop(ids))
 */
export class DownloadsRemoved extends BaseEvent {
  static {
    this.named('downloads.removed')
    this.field('ids', Array, { required: true })
    this.validates('listsAtLeastOneId')
  }

  /**
   * It names a download removed; a list is the type rule's job.
   *
   * @param {import('../../../lib/declarations/validation_errors.js').ValidationErrors} errors
   */
  listsAtLeastOneId (errors) {
    if (this.ids?.length === 0) errors.add('ids', 'listsAtLeastOneId')
  }
}
