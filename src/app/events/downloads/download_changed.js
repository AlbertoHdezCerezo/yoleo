import { BaseEvent } from '../../../lib/events/index.js'

/**
 * Published to every open page when a download changes: it started, or its
 * attempt moved on, made progress, failed or reached the reMarkable (DL-12,
 * DA-2). It carries the download and the attempt that changed, its latest,
 * as their `toObject()`s, which a page turns back into models with
 * `Download.fromObject` and `Attempt.fromObject`. See
 * docs/design/downloads.md#starting-recording-and-listing.
 *
 * @example
 * DownloadChanged.subscribe(context, ({ download, attempt }) => this.show(Download.fromObject(download), Attempt.fromObject(attempt)))
 */
export class DownloadChanged extends BaseEvent {
  static {
    this.named('downloads.changed')
    // Functions, as a null default would give an Object field its empty value, `{}`.
    this.field('download', Object, { required: true, default: () => null })
    this.field('attempt', Object, { required: true, default: () => null })
  }
}
