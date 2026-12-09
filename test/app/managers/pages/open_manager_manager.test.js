import { OpenManagerManager } from '../../../../src/app/managers/pages/open_manager_manager.js'
import { FakeBrowser } from '../../../support/browser/fake_runtime.js'
import { FakeTabs, FakeWindows } from '../../../support/browser/fake_tabs.js'

const READER_URL = 'https://site.example/reading-list-fixture'

// The popup in window 1, over the reader's page; with `managerOpen`, a Manager tab in window 2,
// after a side panel's page open in a tab of its own, which is not the Manager.
// `getContexts` gives YoLeo's own pages open in tabs, with their addresses, as the browser does.
function aBrowser ({ managerOpen = false } = {}) {
  const runtime = new FakeBrowser().page('action/index.html')
  runtime.getContexts = async ({ contextTypes }) => contextTypes.includes('TAB')
    ? tabs.all.filter(tab => tab.url.startsWith(runtime.getURL(''))).map(tab => ({ contextType: 'TAB', tabId: tab.id, windowId: tab.windowId, documentUrl: tab.url }))
    : []
  const manager = { id: 2, windowId: 2, active: false, url: runtime.getURL('options/index.html#downloads'), openerTabId: 1 }
  const tabs = new FakeTabs([
    { id: 1, windowId: 1, active: true, url: READER_URL },
    ...(managerOpen ? [{ id: 3, windowId: 1, active: false, url: runtime.getURL('sidebar/index.html') }, manager] : [])
  ], { currentWindowId: 1 })
  return { runtime, tabs, windows: new FakeWindows() }
}

describe('OpenManagerManager', () => {
  describe('.call', () => {
    test('opens the Manager at the section, from the tab the reader is on', async () => {
      const browser = aBrowser()

      await OpenManagerManager.call({ section: 'pairing', browser })

      const opened = browser.tabs.all.find(tab => tab.id !== 1)
      expect(opened.url).toBe(browser.runtime.getURL('options/index.html#pairing'))
      expect(opened.openerTabId).toBe(1)
      expect(opened.active).toBe(true)
    })

    test('opens it at the item in the section', async () => {
      const browser = aBrowser()

      await OpenManagerManager.call({ section: 'documents', currentItemId: 'd12', browser })

      expect(browser.tabs.all.at(-1).url).toBe(browser.runtime.getURL('options/index.html#documents/d12'))
    })

    test('brings an open Manager forward and moves it to the section, opening no other', async () => {
      const browser = aBrowser({ managerOpen: true })

      await OpenManagerManager.call({ section: 'profile', browser })

      expect(browser.tabs.all).toHaveLength(3)
      const manager = browser.tabs.find(2)
      expect(manager.url).toBe(browser.runtime.getURL('options/index.html#profile'))
      expect(manager.active).toBe(true)
      expect(browser.windows.focusedId).toBe(2)
    })
  })
})
