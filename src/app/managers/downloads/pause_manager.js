import { BaseManager } from '../../../lib/managers/index.js'
import { PauseDownloads } from '../../events/downloads/pause_downloads.js'
import { DownloadsUpdated } from '../../events/downloads/downloads_updated.js'

/**
 * Pauses downloads under way (UC9, UC60), each publishing a
 * `DownloadChanged`. It has no `run` yet: until the business-logic tickets write it,
 * the background replies `EventFailed` (`'INTERNAL'`), and pages show their
 * failure state. It runs in the background. See
 * docs/design/messaging.md#what-it-answers.
 *
 * @example
 * const updated = await Managers.Downloads.Pause.trigger(context, { ids })
 */
export class PauseManager extends BaseManager {
  static {
    this.triggeredBy(PauseDownloads)
    this.repliesWith(DownloadsUpdated)
  }
}
