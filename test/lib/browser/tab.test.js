/**
 * @jest-environment jsdom
 * @jest-environment-options {"url": "https://site.example/private/reading-list-fixture"}
 */
import { Page, PageUnreadableError, Tab } from '../../../src/lib/browser/index.js'
import { FakeScripting, FakeTabs } from '../../support/browser/fake_tabs.js'

// jsdom's own document, at this address (above), stands for the reader's page FakeScripting runs in
const PAGE_URL = 'https://site.example/private/reading-list-fixture'
const MANAGER_URL = 'chrome-extension://yoleo-extension-fixture/options/index.html#new-download'
const PAGE = '<a href="https://site.example/papers/first-fixture.pdf">First paper</a><a href="https://site.example/about">About</a>'

// The reader's page in window 1, and a Manager opened from it in window 2.
function someTabs ({ page = {}, manager = {}, currentWindowId = 1, currentTabId } = {}) {
  return new FakeTabs([
    { id: 1, windowId: 1, active: true, url: PAGE_URL, html: PAGE, ...page },
    { id: 2, windowId: 2, active: true, url: MANAGER_URL, openerTabId: 1, ...manager }
  ], { currentWindowId, currentTabId })
}

// Each build the extension ships, and the global its extension APIs are on (docs/design/browser.md)
const BUILDS = [
  ['chrome', 'chrome'],
  ['edge', 'chrome'],
  ['firefox', 'browser']
]

/** Stands for the build `browser` is for, its extension APIs being `apis`. */
function inBuild (browser, global, apis) {
  process.env.EXTENSION_PUBLIC_BROWSER = browser
  globalThis[global] = apis
}

/** @returns {Promise<unknown>} what the promise rejected with */
async function rejectionOf (promise) {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error('expected the promise to reject')
}

describe('Tab', () => {
  afterEach(() => {
    delete process.env.EXTENSION_PUBLIC_BROWSER
    delete globalThis.chrome
    delete globalThis.browser
  })

  describe('.current', () => {
    test("is the Manager's own tab, in the Manager", async () => {
      const tab = await Tab.current({ tabs: someTabs({ currentWindowId: 2, currentTabId: 2 }) })

      expect(tab).toBeInstanceOf(Tab)
      expect(tab).toMatchObject({ id: 2, openerTabId: 1 })
    })

    test('is null in the popup and the side panel, which are no tabs', async () => {
      expect(await Tab.current({ tabs: someTabs() })).toBeNull()
    })

    test.each(BUILDS)("asks the browser's tabs API unless given one, in %s", async (browser, global) => {
      inBuild(browser, global, { tabs: someTabs({ currentWindowId: 2, currentTabId: 2 }) })

      expect((await Tab.current()).id).toBe(2)
    })
  })

  describe('.active', () => {
    test('is the tab the reader is looking at, in the window of the page that asks', async () => {
      const tab = await Tab.active({ tabs: someTabs() })

      expect(tab).toBeInstanceOf(Tab)
      expect(tab.id).toBe(1)
    })

    test.each(BUILDS)("asks the browser's tabs API unless given one, in %s", async (browser, global) => {
      inBuild(browser, global, { tabs: someTabs({ currentWindowId: 2 }) })

      expect((await Tab.active()).id).toBe(2)
    })
  })

  describe('#isWebPage', () => {
    test.each([
      ['an https: page', 'https://site.example/reading-list'],
      ['an http: page', 'http://site.example/reading-list']
    ])('is true for %s', (_, url) => {
      expect(new Tab({ id: 1, url }).isWebPage).toBe(true)
    })

    test.each([
      ['a browser page', 'chrome://settings/'],
      ['a Firefox page', 'about:preferences'],
      ['a new tab', 'about:newtab'],
      ['a file', 'file:///Users/reader/report.pdf'],
      ['an extension page', MANAGER_URL],
      ['a Firefox extension page', 'moz-extension://yoleo-extension-fixture/manager/index.html'],
      ['a tab whose address the browser hides', undefined]
    ])('is false for %s', (_, url) => {
      expect(new Tab({ id: 1, url }).isWebPage).toBe(false)
    })
  })

  describe('#opener', () => {
    test('is the tab it was opened from', async () => {
      const opener = await new Tab({ id: 2, openerTabId: 1 }).opener({ tabs: someTabs() })

      expect(opener).toBeInstanceOf(Tab)
      expect(opener.id).toBe(1)
    })

    test('is null for a tab opened on its own', async () => {
      expect(await new Tab({ id: 2 }).opener({ tabs: someTabs() })).toBeNull()
    })

    test('is null when the tab it was opened from is closed', async () => {
      expect(await new Tab({ id: 2, openerTabId: 9 }).opener({ tabs: someTabs() })).toBeNull()
    })

    test.each(BUILDS)("asks the browser's tabs API unless given one, in %s", async (browser, global) => {
      inBuild(browser, global, { tabs: someTabs() })

      expect((await new Tab({ id: 2, openerTabId: 1 }).opener()).id).toBe(1)
    })
  })

  describe('#page', () => {
    const tab = new Tab({ id: 1, url: PAGE_URL })
    const scriptingFor = (page = {}) => new FakeScripting(someTabs({ page }))

    test('is a copy of the page the tab shows, with its document links', async () => {
      const page = await tab.page({ scripting: scriptingFor() })

      expect(page).toBeInstanceOf(Page)
      expect(page.links().map(link => link.toObject())).toEqual([
        { url: 'https://site.example/papers/first-fixture.pdf', format: 'pdf', text: 'First paper' }
      ])
    })

    test("runs in the tab's top frame only", async () => {
      const scripting = scriptingFor()

      await tab.page({ scripting })

      expect(scripting.injections.map(({ target }) => target)).toEqual([{ tabId: 1 }])
    })

    test.each(BUILDS)("runs with the browser's scripting API unless given one, in %s", async (browser, global) => {
      inBuild(browser, global, { scripting: scriptingFor() })

      await expect(tab.page()).resolves.toBeInstanceOf(Page)
    })

    test.each([
      ['the browser refuses to run in the tab', tab, { refusesScripts: true }],
      ['the tab is closed', new Tab({ id: 9, url: PAGE_URL }), {}],
      ['the page gives nothing back', tab, { scriptResult: undefined }]
    ])('raises a PageUnreadableError when %s', async (_, tab, page) => {
      expect(await rejectionOf(tab.page({ scripting: scriptingFor(page) }))).toBeInstanceOf(PageUnreadableError)
    })

    test('puts no address in its error (SE-5)', async () => {
      const error = await rejectionOf(tab.page({ scripting: scriptingFor({ refusesScripts: true }) }))

      expect(error.message).not.toContain('site.example')
      expect(error.cause).toBeUndefined()
    })
  })
})
