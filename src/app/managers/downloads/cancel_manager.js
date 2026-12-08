import { BaseManager } from '../../../lib/managers/index.js'
import { CancelDownloads } from '../../events/downloads/cancel_downloads.js'
import { DownloadsUpdated } from '../../events/downloads/downloads_updated.js'

/**
 * Cancels downloads not finished yet (UC11, UC62), each publishing a
 * `DownloadChanged`. It has no `run` yet: until the business-logic tickets write it,
 * the background replies `EventFailed` (`'INTERNAL'`), and pages show their
 * failure state. It runs in the background. See
 * docs/design/messaging.md#what-it-answers.
 *
 * @example
 * const updated = await Managers.Downloads.Cancel.trigger(context, { ids })
 */
export class CancelManager extends BaseManager {
  static {
    this.triggeredBy(CancelDownloads)
    this.repliesWith(DownloadsUpdated)
  }
}
