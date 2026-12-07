/** The id of the extension under test, and of another one. */
export const EXTENSION_ID = 'yoleo-extension-fixture'
export const OTHER_EXTENSION_ID = 'other-extension-fixture'

/** What the browser rejects with when no context receives a message, and when a channel closes before its reply. */
const NO_RECEIVER = 'Could not establish connection. Receiving end does not exist.'
const CHANNEL_CLOSED = 'The message port closed before a response was received.'

/** What `runtime.getContexts` calls an offscreen document. */
const OFFSCREEN_DOCUMENT = 'OFFSCREEN_DOCUMENT'

/**
 * The browser's messaging between an extension's contexts (its background,
 * its pages, its content scripts), each with its own `runtime`, as Chrome
 * and Firefox deliver it:
 *
 * - `sendMessage` reaches the `onMessage` listeners of every other context
 *   of the extension except content scripts, with the sender's information
 *   (`id`, `url`, and `tab` for a content script). The message is cloned on
 *   the way (structured clone).
 * - A listener that returns `true` keeps the channel open; the first
 *   `sendResponse` resolves the sender's promise with the response. When no
 *   listener keeps it open, it resolves with `undefined`.
 * - With no listener to receive it, the promise rejects; when the context
 *   holding a channel open stops (`close()`), it rejects too.
 *
 * A context of another extension delivers into this extension's listeners
 * too, which the browser never does, so specs can check that receivers
 * refuse it anyway.
 *
 * @example
 * const browser = new FakeBrowser()
 * const background = browser.background()
 * const popup = browser.page('popup/index.html')
 * background.onMessage.addListener((message, sender, sendResponse) => { sendResponse('pong'); return true })
 * await popup.sendMessage('ping') // 'pong'
 */
export class FakeBrowser {
  /** @type {FakeRuntime[]} */
  contexts = []
  /** @type {Set<FakeChannel>} the channels waiting for a reply */
  openChannels = new Set()

  /** @returns {FakeRuntime} the extension's background */
  background () {
    return this.#context({ id: EXTENSION_ID, url: extensionUrl(EXTENSION_ID, 'background.js') })
  }

  /**
   * @param {string} path where the page is served inside the extension (`'popup/index.html'`)
   * @returns {FakeRuntime} one of the extension's pages
   */
  page (path) {
    return this.#context({ id: EXTENSION_ID, url: extensionUrl(EXTENSION_ID, path) })
  }

  /**
   * @param {string} path where the document is served inside the extension (`'pages/offscreen.html'`)
   * @returns {FakeRuntime} the extension's offscreen document (FakeOffscreen opens it)
   */
  offscreenDocument (path) {
    return this.#context({ id: EXTENSION_ID, url: extensionUrl(EXTENSION_ID, path) }, { contextType: OFFSCREEN_DOCUMENT })
  }

  /**
   * @param {string} url the web page it runs in
   * @returns {FakeRuntime} one of the extension's content scripts, which receives no runtime message
   */
  contentScript (url) {
    return this.#context({ id: EXTENSION_ID, url, tab: { id: 1 } }, { receives: false })
  }

  /**
   * @param {string} path
   * @returns {FakeRuntime} a page of another extension
   */
  otherExtensionPage (path) {
    return this.#context({ id: OTHER_EXTENSION_ID, url: extensionUrl(OTHER_EXTENSION_ID, path) })
  }

  /**
   * The contexts that are open, as `runtime.getContexts` lists them: those of
   * the types asked for, at the addresses asked for.
   *
   * @param {{ contextTypes?: string[], documentUrls?: string[] }} filter
   * @returns {Array<{ contextType: string, documentUrl: string }>}
   */
  openContexts ({ contextTypes, documentUrls }) {
    return this.contexts
      .filter(context => !context.closed && context.contextType !== undefined)
      .filter(context => !contextTypes || contextTypes.includes(context.contextType))
      .filter(context => !documentUrls || documentUrls.includes(context.sender.url))
      .map(context => ({ contextType: context.contextType, documentUrl: context.sender.url }))
  }

  /**
   * @param {object} sender
   * @param {{ receives?: boolean, contextType?: string }} [options]
   * @returns {FakeRuntime}
   */
  #context (sender, options) {
    const context = new FakeRuntime(this, sender, options)
    this.contexts.push(context)
    return context
  }
}

/**
 * One context's `runtime`: `id`, `getURL`, `getContexts`, `sendMessage` and
 * `onMessage`, plus what specs need: every message it sent, and `close()`,
 * which stops it.
 */
export class FakeRuntime {
  /** @type {unknown[]} every message this context sent, oldest first */
  sentMessages = []
  /** @type {Set<Function>} */
  listeners = new Set()
  /** @type {boolean} whether `close()` stopped it */
  closed = false

  /**
   * @param {FakeBrowser} browser
   * @param {{ id: string, url: string, tab?: object }} sender what receivers get as the sender's information
   * @param {{ receives?: boolean, contextType?: string }} [options] whether runtime messages reach it, and
   *   the type `getContexts` lists it as (only the offscreen document has one)
   */
  constructor (browser, sender, { receives = true, contextType } = {}) {
    this.browser = browser
    this.sender = sender
    this.receives = receives
    this.contextType = contextType
    this.id = sender.id
  }

  /**
   * @param {{ contextTypes?: string[], documentUrls?: string[] }} filter
   * @returns {Promise<Array<{ contextType: string, documentUrl: string }>>} the open contexts that match
   */
  async getContexts (filter) {
    return this.browser.openContexts(filter)
  }

  /**
   * @param {string} path
   * @returns {string} the address of `path` inside this context's extension
   */
  getURL (path) {
    return extensionUrl(this.id, path)
  }

  onMessage = {
    addListener: (listener) => { this.listeners.add(listener) },
    removeListener: (listener) => { this.listeners.delete(listener) },
    hasListener: (listener) => this.listeners.has(listener)
  }

  /**
   * @param {unknown} message
   * @returns {Promise<unknown>} the first response, `undefined` when no listener keeps the channel open
   */
  sendMessage (message) {
    this.sentMessages.push(message)
    const receivers = this.browser.contexts.filter(context => context !== this && context.receives && context.listeners.size > 0)
    if (receivers.length === 0) return Promise.reject(new Error(NO_RECEIVER))

    return new Promise((resolve, reject) => {
      const channel = new FakeChannel(this.browser, resolve, reject)
      this.#deliver(message, receivers, channel)
    })
  }

  /** Stops the context: its listeners are gone, and the channels it held open close. */
  close () {
    this.closed = true
    this.listeners.clear()
    this.browser.openChannels.forEach(channel => channel.closeIfHeldBy(this))
  }

  /**
   * Calls the receivers' listeners after the sender's code has gone on, as the browser does.
   *
   * @param {unknown} message
   * @param {FakeRuntime[]} receivers
   * @param {FakeChannel} channel
   */
  async #deliver (message, receivers, channel) {
    await null
    receivers.forEach(receiver => {
      [...receiver.listeners].forEach(listener => {
        if (listener(structuredClone(message), { ...this.sender }, channel.sendResponse) === true) channel.heldBy(receiver)
      })
    })
    if (!channel.isHeld) channel.sendResponse(undefined)
  }
}

/** One message's way back: settled by the first response, or closed. */
class FakeChannel {
  /** @type {Set<FakeRuntime>} the contexts whose listeners kept it open */
  holders = new Set()
  settled = false

  constructor (browser, resolve, reject) {
    this.browser = browser
    this.resolve = resolve
    this.reject = reject
  }

  get isHeld () {
    return this.holders.size > 0
  }

  heldBy (context) {
    if (this.settled) return

    this.holders.add(context)
    this.browser.openChannels.add(this)
  }

  sendResponse = (response) => {
    if (this.#settle()) this.resolve(structuredClone(response))
  }

  closeIfHeldBy (context) {
    if (this.holders.has(context) && this.#settle()) this.reject(new Error(CHANNEL_CLOSED))
  }

  /** @returns {boolean} whether it was still open */
  #settle () {
    if (this.settled) return false

    this.settled = true
    this.browser.openChannels.delete(this)
    return true
  }
}

/**
 * @param {string} id
 * @param {string} path
 * @returns {string}
 */
function extensionUrl (id, path) {
  return `chrome-extension://${id}/${path}`
}
