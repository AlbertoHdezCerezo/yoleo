/**
 * @jest-environment jsdom
 * @jest-environment-options {"url": "https://site.example/private/reading-list-fixture"}
 */
import { ScanManager } from '../../../../src/app/managers/pages/scan_manager.js'
import { NoPageError } from '../../../../src/app/managers/pages/errors.js'
import { PageUnreadableError } from '../../../../src/lib/browser/index.js'
import { FakeScripting, FakeTabs } from '../../../support/browser/fake_tabs.js'

const SITE = 'site.example'
// jsdom's own document, at this address (above), stands for the reader's page FakeScripting runs in
const PAGE_URL = `https://${SITE}/private/reading-list-fixture`
const LINK = `https://${SITE}/papers/private-paper-fixture.pdf`
const PAGE = `<a href="${LINK}">Private paper</a><a href="https://${SITE}/about">About</a>`
const MANAGER_URL = 'chrome-extension://yoleo-extension-fixture/options/index.html#new-download'

// The browser as YoLeo's page sees it (chrome): the reader's page in window 1, a Manager opened
// from it in window 2. The page that asks is the popup in window 1, or, `inTheManager`, the Manager.
function aBrowser ({ page = {}, manager = {}, inTheManager = false } = {}) {
  const tabs = new FakeTabs([
    { id: 1, windowId: 1, active: true, url: PAGE_URL, html: PAGE, ...page },
    { id: 2, windowId: 2, active: true, url: MANAGER_URL, openerTabId: 1, ...manager }
  ], inTheManager ? { currentWindowId: 2, currentTabId: 2 } : { currentWindowId: 1 })
  process.env.EXTENSION_PUBLIC_BROWSER = 'chrome'
  globalThis.chrome = { tabs, scripting: new FakeScripting(tabs) }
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

afterEach(() => {
  delete process.env.EXTENSION_PUBLIC_BROWSER
  delete globalThis.chrome
})

describe('ScanManager', () => {
  describe('.call', () => {
    test("gives the document links of the reader's page, in page order", async () => {
      aBrowser({ page: { html: `${PAGE}<a href="https://${SITE}/books/second-fixture.epub">Second</a>` } })

      const links = await ScanManager.call()

      expect(links.map(link => link.toObject())).toEqual([
        { url: LINK, format: 'pdf', text: 'Private paper' },
        { url: `https://${SITE}/books/second-fixture.epub`, format: 'epub', text: 'Second' }
      ])
    })

    test('gives no links for a page that links to no document', async () => {
      aBrowser({ page: { html: '<p>Nothing to read</p>' } })

      expect(await ScanManager.call()).toEqual([])
    })

    test('gives the links of the tab the Manager was opened from, in the Manager', async () => {
      aBrowser({ inTheManager: true })

      expect((await ScanManager.call()).map(link => link.url)).toEqual([LINK])
    })

    test.each([
      ['a browser page', { url: 'chrome://settings/' }],
      ['a tab whose address the browser hides', { url: undefined }],
      ['a page the browser refuses to run in', { refusesScripts: true }]
    ])('raises a PageUnreadableError for %s', async (_, page) => {
      aBrowser({ page })

      expect(await rejectionOf(ScanManager.call())).toBeInstanceOf(PageUnreadableError)
    })

    test.each([
      ['opened on its own', { openerTabId: undefined }],
      ['whose tab is closed', { openerTabId: 9 }]
    ])('raises a NoPageError in a Manager %s', async (_, manager) => {
      aBrowser({ manager, inTheManager: true })

      expect(await rejectionOf(ScanManager.call())).toBeInstanceOf(NoPageError)
    })
  })
})
