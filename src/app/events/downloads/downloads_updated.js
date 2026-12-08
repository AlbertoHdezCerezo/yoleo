import { BaseEvent } from '../../../lib/events/index.js'

/** A failure's reason, for every Downloads trigger: no download has that id. */
export const NOT_FOUND_REASON = 'NOT_FOUND'
/** A failure's reason, for Pause, Resume and Cancel: the download is in a state that action doesn't apply to. */
export const WRONG_STATE_REASON = 'WRONG_STATE'

/**
 * The reply to the Downloads triggers that act on several downloads: what
 * was done, download by download, never stopping at a failure (SH-5).
 *
 * @example
 * updated.succeeded // ['download-1']
 * updated.failed    // [{ id: 'download-2', reason: … }]
 */
export class DownloadsUpdated extends BaseEvent {
  static {
    this.named('downloads.updated')
    // the ids done
    this.field('succeeded', Array, { required: true })
    // one { id, reason } for each id that could not be, its reason a code the view puts into words (SH-1)
    this.field('failed', Array, { required: true })
  }
}
