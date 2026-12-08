import { BaseEvent } from '../../../lib/events/index.js'

/**
 * Asks the background to remove every finished download from the list, with
 * its attempts (UC22); the ones still under way stay. The documents stay on
 * the reMarkable. `Downloads.Clear` answers it with a `DownloadsUpdated`, and
 * publishes a `DownloadsRemoved` with the ones it removed.
 *
 * @example
 * const updated = await Managers.Downloads.Clear.trigger(context, {})
 */
export class ClearHistory extends BaseEvent {
  static {
    this.named('downloads.clear')
  }
}
