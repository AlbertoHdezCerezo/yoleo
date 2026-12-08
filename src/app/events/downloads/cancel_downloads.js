import { BaseEvent } from '../../../lib/events/index.js'

/**
 * Asks the background to cancel downloads not finished yet (UC11, UC62).
 * `Downloads.Cancel` answers it with a `DownloadsUpdated`, and publishes a
 * `DownloadChanged` for each download it cancelled.
 *
 * @example
 * const updated = await Managers.Downloads.Cancel.trigger(context, { ids: [download.id] })
 */
export class CancelDownloads extends BaseEvent {
  static {
    this.named('downloads.cancel')
    this.field('ids', Array, { required: true })
    this.validates('listsAtLeastOneId', { field: 'ids' })
  }

  /** @returns {boolean} whether it names a download to cancel; a list is the type rule's job */
  listsAtLeastOneId () {
    return this.ids.length !== 0
  }
}
