import { BaseEvent } from '../../../lib/events/index.js'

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
    // one { id, reason } for each id that could not be
    this.field('failed', Array, { required: true })
  }
}
