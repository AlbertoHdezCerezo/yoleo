import { BaseManager } from '../../../lib/managers/index.js'
import { RemoveDownloads } from '../../events/downloads/remove_downloads.js'
import { DownloadsUpdated } from '../../events/downloads/downloads_updated.js'

/** A download still under way is not removed: it must be cancelled first. */
export const UNFINISHED_REASON = 'UNFINISHED'

/**
 * Removes finished downloads from the list, with their attempts (UC20,
 * UC21), and publishes a `DownloadsRemoved` with them. A download still
 * under way fails with `UNFINISHED_REASON`. It has no `run` yet: until the
 * business-logic tickets write it (#332), the background replies
 * `EventFailed` (`'INTERNAL'`), and pages show their failure state. It runs
 * in the background. See docs/design/messaging.md#what-it-answers.
 *
 * @example
 * const updated = await Managers.Downloads.Remove.trigger(context, { ids })
 */
export class RemoveManager extends BaseManager {
  static {
    this.triggeredBy(RemoveDownloads)
    this.repliesWith(DownloadsUpdated)
  }
}
