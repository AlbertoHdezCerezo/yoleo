import { BaseManager } from '../../../lib/managers/index.js'
import { RestartDownloads } from '../../events/downloads/restart_downloads.js'
import { DownloadsUpdated } from '../../events/downloads/downloads_updated.js'

/** Its latest attempt is under way, or failed for a reason a new attempt can't help (SH-2). */
export const NOT_RETRYABLE_REASON = 'NOT_RETRYABLE'
/** No account is connected: the new attempt failed at once (DL-15). */
export const NO_ACCOUNT_REASON = 'NO_ACCOUNT'

/**
 * Tries downloads again from the start, each as a new attempt: a failed
 * notice's "Try again" (UC18), among others. It has no `run` yet: until the business-logic tickets write it,
 * the background replies `EventFailed` (`'INTERNAL'`), and pages show their
 * failure state. It runs in the background. See
 * docs/design/messaging.md#what-it-answers.
 *
 * @example
 * const updated = await Managers.Downloads.Restart.trigger(context, { ids: notice.downloadIds })
 */
export class RestartManager extends BaseManager {
  static {
    this.triggeredBy(RestartDownloads)
    this.repliesWith(DownloadsUpdated)
  }
}
