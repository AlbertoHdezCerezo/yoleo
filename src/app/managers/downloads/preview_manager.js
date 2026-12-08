import { BaseManager } from '../../../lib/managers/index.js'
import { Preview } from '../../downloads/preview.js'
import { NoAccount } from '../../events/account/no_account.js'
import { DownloadPreviewed } from '../../events/downloads/download_previewed.js'
import { PreviewDownload } from '../../events/downloads/preview_download.js'
import { Account } from '../../models/account.js'
import { NoAccountError } from '../../models/errors.js'

/**
 * Says what a link would send and where, before it is sent (UC5, DL-5): the
 * file's format and size, the name and folder a download of it would have,
 * and the checks the view shows. It reads the file through the transfer
 * host, which runs in the background. With no account connected, the reader
 * sets YoLeo up first (DL-15), and nothing is fetched. The page asks for the
 * site's access at the reader's click, before triggering it (SE-9).
 * See docs/design/downloads.md#previewing.
 *
 * @example
 * const reply = await Managers.Downloads.Preview.trigger(context, { link })
 * reply instanceof DownloadPreviewed // reply.preview, a PreviewRecord
 * reply instanceof NoAccount         // set YoLeo up first
 */
export class PreviewManager extends BaseManager {
  static {
    this.triggeredBy(PreviewDownload)
    this.repliesWith(DownloadPreviewed, NoAccount)
    this.rescues(NoAccountError, NoAccount)
  }

  /**
   * @param {PreviewDownload} event
   * @returns {Promise<DownloadPreviewed>}
   * @throws {NoAccountError} when no account is connected: replied to with a `NoAccount`
   */
  async run ({ link }) {
    await Account.connected()
    const preview = await Preview.read(link, { transfers: this.services.transfers })
    return this.reply(DownloadPreviewed, { preview: preview.toObject() })
  }
}
