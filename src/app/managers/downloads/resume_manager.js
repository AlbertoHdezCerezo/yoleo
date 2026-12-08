import { BaseManager } from '../../../lib/managers/index.js'
import { ResumeDownloads } from '../../events/downloads/resume_downloads.js'
import { DownloadsUpdated } from '../../events/downloads/downloads_updated.js'

/**
 * Resumes downloads that stopped: a notice's "Resume both" (UC35). It has no
 * `run` yet: until the business-logic tickets write it, the background
 * replies `EventFailed` (`'INTERNAL'`), and pages show their failure state.
 * It runs in the background. See docs/design/messaging.md#what-it-answers.
 *
 * @example
 * const updated = await Managers.Downloads.Resume.trigger(context, { ids: notice.downloadIds })
 */
export class ResumeManager extends BaseManager {
  static {
    this.triggeredBy(ResumeDownloads)
    this.repliesWith(DownloadsUpdated)
  }
}
