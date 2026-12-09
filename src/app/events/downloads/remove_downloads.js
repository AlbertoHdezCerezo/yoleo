import { BaseEvent } from '../../../lib/events/index.js'

/**
 * Asks the background to remove finished downloads from the list, with
 * their attempts (UC20, UC21). The documents stay on the reMarkable.
 * `Downloads.Remove` answers it with a `DownloadsUpdated`, and publishes a
 * `DownloadsRemoved` with the ones it removed.
 *
 * @example
 * const updated = await Managers.Downloads.Remove.trigger(context, { ids: [download.id] })
 */
export class RemoveDownloads extends BaseEvent {
  static {
    this.named('downloads.remove')
    this.field('ids', Array, { required: true })
    this.validates('listsAtLeastOneId', { field: 'ids' })
  }

  /** @returns {boolean} whether it names a download to remove; a list is the type rule's job */
  listsAtLeastOneId () {
    return this.ids.length !== 0
  }
}
