/** What the browser rejects with when a tab does not exist, and when it refuses to script a page. */
const NO_TAB = 'No tab with id.'
const CANNOT_ACCESS = 'Cannot access the contents of the page.'

/**
 * One tab, as a spec sets it up: what the browser knows of it, and the page
 * it shows.
 *
 * @typedef {object} FakeTab
 * @property {number} id
 * @property {number} windowId
 * @property {boolean} active
 * @property {number} [openerTabId] the tab it was opened from
 * @property {string} [url] left out for a tab YoLeo has no access to, as the browser hides it
 * @property {string} [html] the page's body
 * @property {boolean} [refusesScripts] whether the browser refuses to script it (the store, a viewer)
 * @property {unknown} [scriptResult] what the page gives back instead of running the function (a page
 *   that is no HTML, a PDF viewer, or one where the function failed)
 */

/**
 * The browser's `tabs` API, as one of YoLeo's pages sees it: `query`
 * (`active`, `currentWindow`), `getCurrent`, and `get`, which rejects for a
 * closed tab. The page is in a window (the popup, the side panel) or is a
 * tab itself (the Manager). Tabs are copied on the way out, without the page.
 *
 * @example
 * const tabs = new FakeTabs([{ id: 1, windowId: 1, active: true, url: 'https://site.example/' }])
 * await tabs.query({ active: true, currentWindow: true }) // [{ id: 1, … }]
 * await tabs.getCurrent()                                 // undefined: the popup is no tab
 */
export class FakeTabs {
  /**
   * @param {FakeTab[]} [tabs]
   * @param {object} [options]
   * @param {number} [options.currentWindowId] the window of the page that asks; the first tab's unless given
   * @param {number} [options.currentTabId] the tab of the page that asks, when it is one (the Manager)
   */
  constructor (tabs = [], { currentWindowId = tabs[0]?.windowId ?? 1, currentTabId } = {}) {
    /** @type {FakeTab[]} */
    this.all = tabs.map(tab => ({ ...tab }))
    this.currentWindowId = currentWindowId
    this.currentTabId = currentTabId
  }

  /**
   * @param {{ active?: boolean, currentWindow?: boolean }} query
   * @returns {Promise<object[]>}
   */
  async query ({ active, currentWindow }) {
    return this.all
      .filter(tab => active === undefined || tab.active === active)
      .filter(tab => !currentWindow || tab.windowId === this.currentWindowId)
      .map(browserTab)
  }

  /** @returns {Promise<object | undefined>} the tab of the page that asks; `undefined` for one that is no tab */
  async getCurrent () {
    return this.currentTabId === undefined ? undefined : browserTab(this.find(this.currentTabId))
  }

  /**
   * @param {number} tabId
   * @returns {Promise<object>}
   */
  async get (tabId) {
    return browserTab(this.find(tabId))
  }

  /**
   * @param {number} tabId
   * @returns {FakeTab} the tab itself, for the fakes and the specs
   * @throws {Error} as the browser rejects, when there is none
   */
  find (tabId) {
    const tab = this.all.find(({ id }) => id === tabId)
    if (tab === undefined) throw new Error(NO_TAB)

    return tab
  }
}

/**
 * The browser's `scripting` API: `executeScript` of a `func` in a tab's top
 * frame. The spec's document (jsdom) shows the tab's page, its body the
 * tab's `html`, and the result comes back copied. It rejects for a closed
 * tab, or one that refuses scripts.
 *
 * @example
 * const scripting = new FakeScripting(tabs)
 * await scripting.executeScript({ target: { tabId: 1 }, func: () => document.title }) // [{ frameId: 0, result: '' }]
 */
export class FakeScripting {
  /** @type {object[]} every injection, oldest first */
  injections = []

  /** @param {FakeTabs} tabs */
  constructor (tabs) {
    this.tabs = tabs
  }

  /**
   * @param {{ target: { tabId: number }, func: Function }} injection
   * @returns {Promise<Array<{ frameId: number, result: unknown }>>}
   */
  async executeScript (injection) {
    this.injections.push(injection)
    const tab = this.tabs.find(injection.target.tabId)
    if (tab.refusesScripts) throw new Error(CANNOT_ACCESS)

    document.body.innerHTML = tab.html ?? ''
    const result = 'scriptResult' in tab ? tab.scriptResult : injection.func()
    return [{ frameId: 0, result: cloned(result) }]
  }
}

/**
 * @param {FakeTab} tab
 * @returns {object} the tab as the browser gives it: without its page, and without what it hides
 *   (the address of a tab YoLeo has no access to; the opener, when there is none)
 */
function browserTab ({ html, refusesScripts, scriptResult, ...tab }) {
  return tab
}

/**
 * A copy of what crosses the browser, as a JSON round trip: the specs' jsdom has no `structuredClone`.
 *
 * @param {unknown} value
 * @returns {unknown}
 */
function cloned (value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value))
}
