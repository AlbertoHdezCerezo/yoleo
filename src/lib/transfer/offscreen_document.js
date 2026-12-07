import { LOG_CONTEXT } from './log_context.js'

/** @typedef {import('../logging/logger.js').Logger} Logger */

/** Where the offscreen page is served inside the extension (`pages/offscreen/index.html`, bundled by Extension.js). */
const OFFSCREEN_PAGE = 'pages/offscreen.html'

/** Why the page is open, as Chrome asks: it holds the files as `Blob`s. */
const REASON = 'BLOBS'
const JUSTIFICATION = 'Holds the files YoLeo downloads while it sends them to the reMarkable.'

/** What `runtime.getContexts` calls an offscreen document. */
const OFFSCREEN_CONTEXT = 'OFFSCREEN_DOCUMENT'

/** How long the document stays open with no job held and none running, unless told otherwise. */
const DEFAULT_IDLE_MS = 30_000

/**
 * Chrome's offscreen document, where the transfer host runs: opened before
 * the first command, and closed once it holds no job and none has run for
 * 30 seconds, so it lives only while it has work. Opening is done once even
 * when commands race, and not done when the document already exists (after
 * the background restarted, say).
 *
 * @example
 * const document = new OffscreenDocument({ offscreen: chrome.offscreen, runtime: chrome.runtime, logger })
 * const file = await document.use(() => sendDownloadCommand())
 * document.hold(file.jobId)
 * // later
 * await document.use(() => sendReleaseCommand())
 * document.release(file.jobId)
 */
export class OffscreenDocument {
  /** @type {object} */
  #offscreen
  /** @type {object} */
  #runtime
  /** @type {Logger} */
  #logger
  /** @type {number} */
  #idleMs
  /** @type {Set<string>} the jobs whose file the host holds */
  #held = new Set()
  /** @type {number} the commands running in it */
  #running = 0
  /** @type {Promise<void> | null} the opening under way */
  #opening = null
  /** @type {Promise<void> | null} the closing under way */
  #closing = null
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  #closeTimer

  /**
   * @param {object} dependencies
   * @param {object} dependencies.offscreen the browser's `offscreen`: `createDocument` and `closeDocument`
   * @param {object} dependencies.runtime the browser's `runtime`: `getURL` and `getContexts`
   * @param {Logger} dependencies.logger
   * @param {number} [dependencies.idleMs] how long it stays open with nothing to do (30 seconds unless given)
   */
  constructor ({ offscreen, runtime, logger, idleMs = DEFAULT_IDLE_MS }) {
    this.#offscreen = offscreen
    this.#runtime = runtime
    this.#logger = logger
    this.#idleMs = idleMs
  }

  /**
   * Opens the document if it is not open, then runs `task`, a command to the
   * host. The document stays open while it runs.
   *
   * @template T
   * @param {() => Promise<T>} task
   * @returns {Promise<T>} what `task` resolves with
   */
  async use (task) {
    clearTimeout(this.#closeTimer)
    this.#running += 1
    try {
      await this.#open()
      return await task()
    } finally {
      this.#running -= 1
      this.#closeWhenIdle()
    }
  }

  /**
   * Notes that the host holds the job's file: the document stays open until it is released.
   *
   * @param {string} jobId
   */
  hold (jobId) {
    clearTimeout(this.#closeTimer)
    this.#held.add(jobId)
  }

  /**
   * Notes that the host dropped the job's file.
   *
   * @param {string} jobId
   */
  release (jobId) {
    this.#held.delete(jobId)
    this.#closeWhenIdle()
  }

  /** @returns {Promise<void>} once the document is open: one creation for racing callers */
  #open () {
    this.#opening ??= this.#openOnce().finally(() => { this.#opening = null })
    return this.#opening
  }

  async #openOnce () {
    await this.#closing
    if (await this.#exists()) return

    await this.#offscreen.createDocument({ url: OFFSCREEN_PAGE, reasons: [REASON], justification: JUSTIFICATION })
    this.#logger.info('opened the offscreen document', LOG_CONTEXT)
  }

  /** @returns {Promise<boolean>} whether the document is open, whoever opened it */
  async #exists () {
    const contexts = await this.#runtime.getContexts({
      contextTypes: [OFFSCREEN_CONTEXT],
      documentUrls: [this.#runtime.getURL(OFFSCREEN_PAGE)]
    })
    return contexts.length > 0
  }

  /** Closes the document after the idle time, when no job is held and none is running. */
  #closeWhenIdle () {
    clearTimeout(this.#closeTimer)
    if (this.#held.size > 0 || this.#running > 0) return

    this.#closeTimer = setTimeout(() => {
      this.#closing = this.#close().finally(() => { this.#closing = null })
    }, this.#idleMs)
  }

  async #close () {
    try {
      await this.#offscreen.closeDocument()
      this.#logger.info(`closed the offscreen document after ${this.#idleMs} ms with nothing to do`, LOG_CONTEXT)
    } catch (error) {
      // It was already closed: by Chrome, or because it failed
      this.#logger.debug(`the offscreen document was not open to close (${error.name})`, LOG_CONTEXT)
    }
  }
}
