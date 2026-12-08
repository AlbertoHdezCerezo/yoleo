import { extensionApi } from '../../../lib/browser/index.js'
import { PAGES } from '../../../lib/messaging/sender.js'
import { SectionAddress } from '../../pages/section_address.js'
import { Tab } from '../../pages/tab.js'

/** The kind of context `runtime.getContexts` gives for an extension page open in a tab. */
const TAB_CONTEXT = 'TAB'

/**
 * Opens YoLeo's Manager at a section, and at an item in it
 * (`options/index.html#documents/d12`), or brings the open one forward and
 * moves it there: for the sections the popup and the side panel don't show
 * (the profile, the set-up wizard). A new Manager is opened from the tab the
 * reader is on, which the browser keeps as its `openerTabId`, so the
 * Manager's New download reads that tab (Pages.Scan). It runs in the page,
 * which may open tabs itself, with no event (docs/design/managers.md ›
 * Managers that run in the page).
 *
 * @example
 * await Managers.Pages.OpenManager.call({ section: 'pairing' })
 * await Managers.Pages.OpenManager.call({ section: 'documents', currentItemId: 'd12' })
 */
export class OpenManagerManager {
  /**
   * @param {object} options
   * @param {string} options.section one of the app layout's sections
   * @param {string} [options.currentItemId] the item to open in it
   * @param {object} [options.browser] the browser's extension API (`runtime`, `tabs`, `windows`) unless given
   * @returns {Promise<void>} once the Manager's tab shows the section
   */
  static async call ({ section, currentItemId = '', browser = extensionApi() }) {
    const { runtime, tabs, windows } = browser
    const page = runtime.getURL(PAGES.manager)
    const url = `${page}${SectionAddress.of({ section, currentItemId }).hash}`
    // YoLeo's own contexts, with their addresses: `tabs` would hide a tab's address without the `tabs` permission
    const open = (await runtime.getContexts({ contextTypes: [TAB_CONTEXT] })).find(context => context.documentUrl.startsWith(page))
    if (open === undefined) {
      const reader = await Tab.active({ tabs })
      await tabs.create({ url, openerTabId: reader.id })
      return
    }

    // Only the hash changes, so the open Manager is not loaded again: it follows its address
    await tabs.update(open.tabId, { url, active: true })
    await windows.update(open.windowId, { focused: true })
  }
}
