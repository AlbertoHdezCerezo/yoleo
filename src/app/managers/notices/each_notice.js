import { BatchFailure, BatchOutcome } from '../../../lib/managers/index.js'
import { RecordNotFoundError } from '../../../lib/storage/index.js'
import { Notice } from '../../models/notice.js'

/** Why a notice was not marked read or removed: there is none with that id, as another page removed it. */
export const NOT_FOUND_REASON = 'NOT_FOUND'

/**
 * Does `work` to each notice, in turn, so the writes never race each other;
 * a notice that is gone never stops the others (SH-5).
 *
 * @param {string[]} ids
 * @param {(notice: Notice) => Promise<unknown>} work
 * @returns {Promise<BatchOutcome>} the ids done, and `NOT_FOUND_REASON` for each notice that is gone
 */
export async function eachNotice (ids, work) {
  const found = await ids.reduce(async (previous, id) => [...await previous, await didWorkOn(id, work)], Promise.resolve([]))

  return new BatchOutcome({
    succeeded: ids.filter((id, index) => found[index]),
    failed: ids.flatMap((id, index) => found[index] ? [] : [new BatchFailure({ id, reason: NOT_FOUND_REASON })])
  })
}

/**
 * @param {string} id
 * @param {(notice: Notice) => Promise<unknown>} work
 * @returns {Promise<boolean>} whether the notice was there, and the work done
 */
async function didWorkOn (id, work) {
  try {
    await work(await Notice.find(id))
    return true
  } catch (error) {
    if (error instanceof RecordNotFoundError) return false
    throw error
  }
}
