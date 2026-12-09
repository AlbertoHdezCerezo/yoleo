import { extensionApi } from './extension_api.js'
import { PageUnreadableError } from './errors.js'
import { Page } from './page.js'

/** The schemes of the pages YoLeo may read; any other is a browser page (`chrome:`, `about:`) or a file. */
const WEB_PROTOCOLS = Object.freeze(['http:', 'https:'])

/**
 * What the page tells of itself, as it crosses the browser (structured clone).
 *
 * @typedef {object} PageSnapshot
 * @property {string} html the page's markup as it is now
 * @property {string} url its address
 * @property {string} baseUrl what its relative links resolve against
 * @property {string} contentType its media type
 */

/**
 * A browser tab, as YoLeo sees it: its id, the tab it was opened from and
 * the address of the page it shows. The browser gives the address only for
 * a tab YoLeo was given access to (`activeTab`, when the reader opens YoLeo
 * there), and YoLeo reads a page only then (SE-9). Addresses and pages are
 * the reader's: never logged (SE-5).
 *
 * @example
 * const tab = await Tab.active()   // in an extension page that is no tab, such as a popup
 * tab.isWebPage                    // true
 * (await tab.page()).links()       // its DocumentLinks
 */
export class Tab {
  /**
   * @param {object} [dependencies]
   * @param {object} [dependencies.tabs] the browser's `tabs` API unless given
   * @returns {Promise<Tab | null>} the tab of the extension page that asks; `null` in a page that is no tab, such as a popup or a side panel
   */
  static async current ({ tabs = extensionApi().tabs } = {}) {
    const tab = await tabs.getCurrent()
    return tab === undefined ? null : new Tab(tab)
  }

  /**
   * @param {object} [dependencies]
   * @param {object} [dependencies.tabs] the browser's `tabs` API unless given
   * @returns {Promise<Tab>} the tab the reader is looking at, in the window of YoLeo's page that asks
   */
  static async active ({ tabs = extensionApi().tabs } = {}) {
    const [tab] = await tabs.query({ active: true, currentWindow: true })
    return new Tab(tab)
  }

  /**
   * @param {object} attributes as the browser's `tabs` API gives them
   * @param {number} attributes.id the browser's id of the tab
   * @param {number} [attributes.openerTabId] the tab it was opened from; none when that tab is closed
   * @param {string} [attributes.url] the page's address; none when the browser hides it
   */
  constructor ({ id, openerTabId = null, url }) {
    /** @type {number} */
    this.id = id
    /** @type {number | null} */
    this.openerTabId = openerTabId
    /** @type {URL | null} */
    this.url = URL.parse(url ?? '')

    Object.freeze(this)
  }

  /** @returns {boolean} whether it shows a web page, which YoLeo may read: an http(s) address it can see */
  get isWebPage () {
    return WEB_PROTOCOLS.includes(this.url?.protocol)
  }

  /**
   * @param {object} [dependencies]
   * @param {object} [dependencies.tabs] the browser's `tabs` API unless given
   * @returns {Promise<Tab | null>} the tab it was opened from; `null` when there is none or it is closed
   */
  async opener ({ tabs = extensionApi().tabs } = {}) {
    if (this.openerTabId === null) return null

    // The browser rejects for a tab that no longer exists
    return tabs.get(this.openerTabId).then(tab => new Tab(tab), () => null)
  }

  /**
   * A copy of the page it shows now. A small function runs in the tab's top
   * frame and gives the page's markup back; YoLeo parses it into a document
   * of its own, where the page's scripts cannot reach.
   *
   * @param {object} [dependencies]
   * @param {object} [dependencies.scripting] the browser's `scripting` API unless given
   * @returns {Promise<Page>}
   * @throws {PageUnreadableError} when the browser does not let it run there, or it gives nothing back
   */
  async page ({ scripting = extensionApi().scripting } = {}) {
    const [injection] = await scripting.executeScript({ target: { tabId: this.id }, func: snapshotOfThePage })
      // The browser refuses some pages (the store, a viewer) or the tab went away. Its message
      // quotes the address (SE-5), so the error does not carry it
      .catch(() => { throw new PageUnreadableError('YoLeo could not run in the tab') })
    if (injection?.result == null) throw new PageUnreadableError('The page gave no copy of itself back')

    return Page.fromSnapshot(injection.result)
  }
}

/**
 * Runs in the reader's page, sent there as its source text: it can name
 * nothing outside itself.
 *
 * @returns {PageSnapshot}
 */
function snapshotOfThePage () {
  return {
    html: document.documentElement.outerHTML,
    url: document.URL,
    baseUrl: document.baseURI,
    contentType: document.contentType
  }
}
