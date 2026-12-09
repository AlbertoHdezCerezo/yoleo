import { BaseEvent } from '../../../lib/events/index.js'

/**
 * Tells every open page that a download changed: its state, its progress,
 * its log, or a new attempt. It carries the download and its latest attempt
 * as `toObject()`s, which a page turns back into models with
 * `Download.fromObject` and `Attempt.fromObject`.
 *
 * @example
 * DownloadChanged.subscribe(context, ({ download, attempt }) => this.show(Download.fromObject(download), Attempt.fromObject(attempt)))
 */
export class DownloadChanged extends BaseEvent {
  static {
    this.named('downloads.changed')
    // the Download's toObject(); a function, as a null default would give an Object field its empty value, `{}`
    this.field('download', Object, { required: true, default: () => null })
    // its latest Attempt's toObject()
    this.field('attempt', Object, { required: true, default: () => null })
  }
}
