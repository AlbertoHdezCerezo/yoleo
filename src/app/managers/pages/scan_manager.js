import { PageUnreadableError, Tab } from '../../../lib/browser/index.js'
import { BaseManager } from '../base_manager.js'
import { NoPageError } from './errors.js'

/**
 * Finds the documents linked from the page the reader is on (UC5, DL-1), for
 * New download to list: the tab behind the popup or the side panel, or the
 * tab the Manager was opened from. It runs in YoLeo's page, which may read
 * the tab with the access the reader's click gave (`activeTab`, SE-9), so it
 * needs no background and no event (docs/design/managers.md › Managers that
 * run in the page). Links are the reader's: never logged (SE-5).
 *
 * @example
 * try {
 *   const links = await Managers.Pages.Scan.call() // DocumentLinks, in page order
 * } catch (error) {
 *   // NoPageError or PageUnreadableError: the view says why
 * }
 */
export class ScanManager extends BaseManager {
  /**
   * @returns {Promise<import('../../../lib/link_scraper/index.js').DocumentLink[]>}
   * @throws {NoPageError} when the Manager was opened on its own, or the tab it was opened from is closed
   * @throws {PageUnreadableError} when the tab shows no web page YoLeo may read
   */
  async call () {
    // Only the Manager is a tab: the popup and the side panel read the tab the reader is on
    const manager = await Tab.current()
    const tab = manager === null ? await Tab.active() : await manager.opener()
    if (tab === null) throw new NoPageError('There is no tab to read')
    if (!tab.isWebPage) throw new PageUnreadableError('The tab shows no web page YoLeo may read')

    return (await tab.page()).links()
  }
}
