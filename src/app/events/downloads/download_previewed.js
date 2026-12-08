import { BaseEvent } from '../../../lib/events/index.js'

/**
 * The reply to a `PreviewDownload`: what the link would send and where, as
 * the New download view and the link widget show it. `preview` is
 * `Preview#toObject()`: a preview that found blocking checks is still a
 * `DownloadPreviewed`, and the view decides what to show.
 * See docs/design/downloads.md#previewing.
 *
 * @example
 * reply.preview.format // 'pdf'
 * reply.preview.checks // [{ kind: 'sentBefore', sentAt: '2026-11-12T10:00:00.000Z', folderPath: '/YoLeo' }]
 */
export class DownloadPreviewed extends BaseEvent {
  static {
    this.named('downloads.previewed')
    // A function, as a null default would give an Object field its empty value, `{}`.
    this.field('preview', Object, { required: true, default: () => null })
  }
}
