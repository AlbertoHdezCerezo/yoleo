import { extensionApi } from './extension_api.js'
import { PAGES } from '../messaging/sender.js'
import { Tab } from './tab.js'

/** The kind of context `runtime.getContexts` gives for an extension page open in a tab. */
const TAB_CONTEXT = 'TAB'

/**
 * The Manager's tab: opening it at a section, and at an item in it
 * (`options/index.html?section=documents&item=d12`), or bringing the open
 * one forward there. The popup and the side panel open it for the sections
 * they don't show (the profile, the set-up wizard). A new Manager is opened
 * from the tab the reader is on, which the browser keeps as its
 * `openerTabId`, so the Manager's New download reads that tab (Pages.Scan).
 * The Manager reads `section` and `item` once, when it loads.
 *
 * @example
 * await ManagerTab.open({ section: 'pairing' })
 * await ManagerTab.open({ section: 'documents', item: 'd12' })
 */
export class ManagerTab {
  /**
   * @param {object} options
   * @param {string} options.section the section to show, one the Manager's layout has
   * @param {string | null} [options.item] the id of the item to open in it
   * @param {object} [options.browser] the browser's extension API (`runtime`, `tabs`, `windows`) unless given
   * @returns {Promise<void>} once the Manager's tab shows the section
   */
  static async open ({ section, item = null, browser = extensionApi() }) {
    const { runtime, tabs, windows } = browser
    const page = runtime.getURL(PAGES.manager)
    const url = `${page}?${new URLSearchParams({ section, ...(item === null ? {} : { item }) })}`
    // YoLeo's own contexts, with their addresses: `tabs` would hide a tab's address without the `tabs` permission
    const open = (await runtime.getContexts({ contextTypes: [TAB_CONTEXT] })).find(context => context.documentUrl.startsWith(page))
    if (open === undefined) {
      const reader = await Tab.active({ tabs })
      await tabs.create({ url, openerTabId: reader.id })
      return
    }

    // A new address loads the Manager again, at the section
    await tabs.update(open.tabId, { url, active: true })
    await windows.update(open.windowId, { focused: true })
  }
}
