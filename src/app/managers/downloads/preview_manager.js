import { TransferHost } from '../../../lib/transfer/index.js'
import { Preview } from '../../downloads/preview.js'
import { Account } from '../../models/account.js'
import { BaseManager } from '../base_manager.js'

/**
 * Says what a link would send and where, before it is sent (UC5, DL-5): the
 * file's format and size, the name and folder a download of it would have,
 * and the checks the view shows. It runs in the page and is called directly:
 * it reads the file through a transfer host of the page's own, and keeps
 * nothing, so the popup closing mid-preview is harmless. With no account
 * connected, the reader sets YoLeo up first (DL-15), and nothing is fetched.
 * The page asks for the site's access at the reader's click, before calling
 * it (SE-9). Links, names and sites are never logged (SE-5). See
 * docs/design/downloads.md#previewing.
 *
 * @example
 * try {
 *   const preview = await Managers.Downloads.Preview.call(link)
 *   preview.toObject() // { url, site, format, size, name, folderPath, checks, … }
 * } catch (error) {
 *   // NoAccountError: set YoLeo up first
 * }
 */
export class PreviewManager extends BaseManager {
  /**
   * @param {string} link a web address
   * @param {object} [options]
   * @param {TransferHost} [options.transfers] the page's own host by default (`TransferHost.instantiate()`)
   * @returns {Promise<Preview>}
   * @throws {import('../../models/errors.js').NoAccountError} when no account is connected (DL-15)
   */
  async call (link, { transfers = TransferHost.instantiate() } = {}) {
    await Account.connected()
    return Preview.read(link, { transfers })
  }
}
