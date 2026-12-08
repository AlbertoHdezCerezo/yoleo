import { BaseEvent } from '../../../lib/events/index.js'

/**
 * Asks the background to try downloads again from the start, each as a new
 * attempt: a failed notice's "Try again" (UC18), among others.
 * `Downloads.Restart` answers it with a `DownloadsUpdated`.
 *
 * @example
 * const updated = await Managers.Downloads.Restart.trigger(context, { ids: notice.downloadIds })
 */
export class RestartDownloads extends BaseEvent {
  static {
    this.named('downloads.restart')
    this.field('ids', Array, { required: true })
    this.validates('listsAtLeastOneId', { field: 'ids' })
  }

  /** @returns {boolean} whether it names a download to try again; a list is the type rule's job */
  listsAtLeastOneId () {
    return this.ids.length !== 0
  }
}
