import { BaseEvent } from '../../../lib/events/index.js'

/**
 * Asks the background to resume downloads that stopped: a notice's "Resume
 * both" (UC35). `Downloads.Resume` answers it with a `DownloadsUpdated`.
 *
 * @example
 * const updated = await Managers.Downloads.Resume.trigger(context, { ids: notice.downloadIds })
 */
export class ResumeDownloads extends BaseEvent {
  static {
    this.named('downloads.resume')
    this.field('ids', Array, { required: true })
    this.validates('listsAtLeastOneId', { field: 'ids' })
  }

  /** @returns {boolean} whether it names a download to resume; a list is the type rule's job */
  listsAtLeastOneId () {
    return this.ids.length !== 0
  }
}
