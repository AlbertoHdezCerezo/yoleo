import { Notice } from '../../models/notice.js'
import { eachNotice } from './each_notice.js'

/**
 * Removes every notice, once the reader confirmed it in the view (UC66). It
 * runs in the page and is called directly, and tells no other page. See
 * docs/design/managers.md#the-notices-managers.
 *
 * @example
 * const outcome = await Managers.Notices.Clear.call()
 * outcome.succeeded // the ids of every notice there was
 */
export class ClearManager {
  /** @returns {Promise<import('../../../lib/managers/index.js').BatchOutcome>} the ids of the notices it removed */
  static async call () {
    const notices = await Notice.search()
    return eachNotice(notices.map(({ id }) => id), notice => notice.destroy())
  }
}
