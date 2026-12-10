import { BaseManager } from '../../../lib/managers/index.js'
import { NoAccount } from '../../events/account/no_account.js'
import { DownloadStarted } from '../../events/downloads/download_started.js'
import { StartDownload } from '../../events/downloads/start_download.js'

/**
 * Sends a link to the reMarkable (UC8): saves the download and its first
 * attempt, and queues its job for the worker. Only its contract is here,
 * for the New download section to trigger: its `run` is #331's, and until then
 * the background replies `EventFailed`. With no account connected the
 * reader sets YoLeo up first (DL-15).
 *
 * @example
 * const reply = await Managers.Downloads.Start.trigger(context, { link, name, folderPath })
 * reply instanceof DownloadStarted // reply.download, reply.attempt
 * reply instanceof NoAccount       // set YoLeo up first
 */
export class StartManager extends BaseManager {
  static {
    this.triggeredBy(StartDownload)
    this.repliesWith(DownloadStarted, NoAccount)
  }
}
