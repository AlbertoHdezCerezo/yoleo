import { BaseEvent } from '../../../lib/events/index.js'

/**
 * Asks the background to pause downloads under way (UC9, UC60). `Downloads.Pause`
 * answers it with a `DownloadsUpdated`, and publishes a `DownloadChanged`
 * for each download it paused.
 *
 * @example
 * const updated = await Managers.Downloads.Pause.trigger(context, { ids: [download.id] })
 */
export class PauseDownloads extends BaseEvent {
  static {
    this.named('downloads.pause')
    this.field('ids', Array, { required: true })
    this.validates('listsAtLeastOneId', { field: 'ids' })
  }

  /** @returns {boolean} whether it names a download to pause; a list is the type rule's job */
  listsAtLeastOneId () {
    return this.ids.length !== 0
  }
}
