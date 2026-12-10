import { RecordNotFoundError } from '../../../lib/storage/index.js'
import { DownloadChanged } from '../../events/downloads/download_changed.js'
import { Download } from '../../models/download.js'
import { DownloadStateError } from '../../models/errors.js'

/**
 * Does `work` to each download, in turn, so the writes never race each
 * other, and never stops at one it cannot do (SH-5): a download that is
 * gone, as another page removed it, is skipped, and so is one the model
 * refuses in its state (`DownloadStateError`), which the view compares with
 * what it asked for.
 *
 * @param {string[]} ids
 * @param {(download: Download) => Promise<unknown>} work
 * @returns {Promise<Download[]>} the downloads it did the work to, in the order given
 */
export async function eachDownload (ids, work) {
  return ids.reduce(async (previous, id) => [...await previous, ...await workedOn(id, work)], Promise.resolve([]))
}

/**
 * Tells the other open pages that a download changed, with its latest attempt.
 *
 * @param {import('../../context/provided_context.js').ApplicationContext} context the page's application context
 * @param {Download} download
 * @param {import('../../models/attempt.js').Attempt} attempt its latest
 * @returns {Promise<void>}
 */
export async function publishChange (context, download, attempt) {
  await context.publish(new DownloadChanged({ download: download.toObject(), attempt: attempt.toObject() }, { sender: context.sender }))
}

/**
 * @param {string} id
 * @param {(download: Download) => Promise<unknown>} work
 * @returns {Promise<Download[]>} the download, the work done; none when it is gone or its state refuses it
 */
async function workedOn (id, work) {
  try {
    const download = await Download.find(id)
    await work(download)
    return [download]
  } catch (error) {
    if (error instanceof RecordNotFoundError || error instanceof DownloadStateError) return []
    throw error
  }
}
