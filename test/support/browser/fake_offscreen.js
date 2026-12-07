/** What Chrome rejects with when a second document is created, and when there is none to close. */
const ALREADY_OPEN = 'Only a single offscreen document may be created.'
const NONE_OPEN = 'No current offscreen document.'

/**
 * Chrome's `offscreen`, opening its one document as a context of a
 * FakeBrowser, so runtime messages reach it and `runtime.getContexts` lists
 * it. When the document opens, `onOpen` runs with its `runtime`, as the
 * page's script does (`new TransferHost({ runtime, … }).listen()`).
 *
 * Like Chrome, it refuses a second document while one is open, and closing
 * with none open; it answers after the caller's code has gone on.
 *
 * @example
 * const browser = new FakeBrowser()
 * const offscreen = new FakeOffscreen(browser, { onOpen: (runtime) => host(runtime).listen() })
 * await offscreen.createDocument({ url: 'pages/offscreen.html', reasons: ['BLOBS'], justification: '…' })
 * offscreen.created   // 1
 */
export class FakeOffscreen {
  /** @type {number} the documents created so far */
  created = 0
  /** @type {number} the documents closed so far */
  closed = 0
  /** @type {Array<{ url: string, reasons: string[], justification: string }>} what each creation was asked with */
  creations = []
  /** @type {import('./fake_runtime.js').FakeRuntime | null} the open document */
  document = null

  /**
   * @param {import('./fake_runtime.js').FakeBrowser} browser
   * @param {{ onOpen?: (runtime: import('./fake_runtime.js').FakeRuntime) => void }} [options]
   */
  constructor (browser, { onOpen = () => {} } = {}) {
    this.browser = browser
    this.onOpen = onOpen
  }

  /**
   * @param {{ url: string, reasons: string[], justification: string }} options
   * @returns {Promise<void>}
   */
  createDocument = async (options) => {
    await null
    if (this.document) throw new Error(ALREADY_OPEN)

    this.creations.push(options)
    this.created += 1
    this.document = this.browser.offscreenDocument(options.url)
    this.onOpen(this.document)
  }

  /** @returns {Promise<void>} */
  closeDocument = async () => {
    await null
    if (!this.document) throw new Error(NONE_OPEN)

    this.document.close()
    this.document = null
    this.closed += 1
  }
}
