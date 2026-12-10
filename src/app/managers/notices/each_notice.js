import { RecordNotFoundError } from '../../../lib/storage/index.js'
import { Notice } from '../../models/notice.js'

/**
 * Does `work` to each notice, in turn, so the writes never race each other.
 * A notice that is gone, as another page removed it, is skipped and never
 * stops the others (SH-5).
 *
 * @param {string[]} ids
 * @param {(notice: Notice) => Promise<unknown>} work
 * @returns {Promise<Notice[]>} the notices it did the work to, in the order given
 */
export async function eachNotice (ids, work) {
  return ids.reduce(async (previous, id) => [...await previous, ...await workedOn(id, work)], Promise.resolve([]))
}

/**
 * @param {string} id
 * @param {(notice: Notice) => Promise<unknown>} work
 * @returns {Promise<Notice[]>} the notice, the work done; none when it is gone
 */
async function workedOn (id, work) {
  try {
    const notice = await Notice.find(id)
    await work(notice)
    return [notice]
  } catch (error) {
    if (error instanceof RecordNotFoundError) return []
    throw error
  }
}
