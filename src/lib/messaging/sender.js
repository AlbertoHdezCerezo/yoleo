/**
 * YoLeo's extension pages, by the name an event's `sender` takes, and the
 * path each is served at inside the built extension. Extension.js names
 * each page's folder after its manifest key, whatever its source file
 * (`src/app/initializers/`): the popup (`popup.html`) is the action's, the
 * side panel (`side_panel.html`) the sidebar's, the Manager
 * (`manager.html`) the options page's.
 */
export const PAGES = Object.freeze({
  popup: 'action/index.html',
  sidePanel: 'sidebar/index.html',
  manager: 'options/index.html'
})

/**
 * The browser's information about who sent a message (`runtime.onMessage`'s
 * second argument): its extension's `id`, the `url` of the page or frame,
 * and the `tab` it runs in, if any.
 *
 * @typedef {object} BrowserSender
 * @property {string} [id]
 * @property {string} [url]
 * @property {object} [tab]
 */

/**
 * Who sent a message, as YoLeo sees it, read from the browser's own sender
 * information, never from the message: whether it is YoLeo itself, and
 * which of YoLeo's pages it is. A content script runs inside a web page, so
 * its `url` is the web page's and it is neither.
 *
 * @example
 * const sender = new Sender(browserSender, browser.runtime)
 * sender.page     // 'popup', 'sidePanel', 'manager', or null
 * sender.isYoLeo  // true for YoLeo's pages and its background
 */
export class Sender {
  /** @type {BrowserSender} */
  #browserSender
  /** @type {{ id: string, getURL: (path: string) => string }} */
  #runtime

  /**
   * @param {BrowserSender} browserSender the browser's information about who sent the message
   * @param {{ id: string, getURL: (path: string) => string }} runtime the receiving side's `runtime`
   */
  constructor (browserSender, runtime) {
    this.#browserSender = browserSender
    this.#runtime = runtime
  }

  /** @returns {boolean} whether the message comes from this extension, from one of its own documents */
  get isYoLeo () {
    // A prefix of the address, not its origin: an extension address's origin is 'null' in some engines
    return this.#browserSender.id === this.#runtime.id && Boolean(this.#url?.href.startsWith(this.#extensionUrl('').href))
  }

  /** @returns {import('../events/base_event.js').EventSender | null} the YoLeo page it is, or `null` when it is none */
  get page () {
    if (!this.isYoLeo) return null

    const page = Object.keys(PAGES).find(name => this.#url.pathname === this.#extensionUrl(PAGES[name]).pathname)
    return page ?? null
  }

  /** @returns {URL | null} the address of the document that sent it; `null` when the browser gives none */
  get #url () {
    return URL.parse(this.#browserSender.url ?? '')
  }

  /**
   * @param {string} path
   * @returns {URL} the address of `path` inside this extension
   */
  #extensionUrl (path) {
    return new URL(this.#runtime.getURL(path))
  }
}
