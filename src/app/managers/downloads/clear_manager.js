import { BaseManager } from '../../../lib/managers/index.js'
import { ClearHistory } from '../../events/downloads/clear_history.js'
import { DownloadsUpdated } from '../../events/downloads/downloads_updated.js'

/**
 * Removes every finished download from the list, with its attempts (UC22),
 * and publishes a `DownloadsRemoved` with them; the ones under way stay. It
 * has no `run` yet: until the business-logic tickets write it (#332), the
 * background replies `EventFailed` (`'INTERNAL'`), and pages show their
 * failure state. It runs in the background. See
 * docs/design/messaging.md#what-it-answers.
 *
 * @example
 * const updated = await Managers.Downloads.Clear.trigger(context, {})
 */
export class ClearManager extends BaseManager {
  static {
    this.triggeredBy(ClearHistory)
    this.repliesWith(DownloadsUpdated)
  }
}
