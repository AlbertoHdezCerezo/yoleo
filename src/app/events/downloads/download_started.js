import { BaseEvent } from '../../../lib/events/index.js'

/**
 * The reply to a `StartDownload`: the download, saved with its first
 * attempt, whose job is queued. Both are their models' `toObject()`s, which
 * the page turns back into models with `fromObject`.
 *
 * @example
 * Download.fromObject(reply.download).name // 'Attention Is All You Need'
 * Attempt.fromObject(reply.attempt).folderPath // '/Papers'
 */
export class DownloadStarted extends BaseEvent {
  static {
    this.named('downloads.started')
    // Functions, as a null default would give an Object field its empty value, `{}`.
    this.field('download', Object, { required: true, default: () => null })
    this.field('attempt', Object, { required: true, default: () => null })
  }
}
