import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { chromium } from 'playwright'

/** The recorder's script, as `extension build tools/recorder` bundles it: `recorder.js` and everything it imports. */
const RECORDER_SCRIPT_URL = new URL('../dist/chromium/options/index.js', import.meta.url)

/** The installed Google Chrome (macOS): Google's sign-in refuses Playwright's Chromium ("Chrome for Testing"). */
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

/** Where the user signs in: the web app, which sends a signed-out visitor to reMarkable's login. */
const SIGN_IN_URL = 'https://app.remarkable.com/'

/**
 * reMarkable's login, as YoLeo's `Session` renews through it, coming back to
 * a plain file of the web app's: the session is renewed as a page load, and
 * none of the web app's own code runs, so it never reads the library.
 */
const RENEWING_URL = 'https://app.remarkable.com/api/auth/login?returnTo=%2Frobots.txt'

/** The host the login comes back to once the session is renewed; anywhere else, nobody is signed in. */
const WEB_APP_HOST = 'app.remarkable.com'

/**
 * The same cookie storage as Playwright's own launches (a stand-in keychain),
 * so the browser opened by hand and the one Playwright drives read each
 * other's login.
 */
const COOKIE_STORAGE = ['--use-mock-keychain', '--password-store=basic']

/**
 * The installed Google Chrome, driven by Playwright, in a profile that keeps
 * the reMarkable login between runs, with a tab on the web app's host. The
 * recorder's script runs in that tab, so its requests carry the login as the
 * web app's own do: the cookie never reaches Node.
 *
 * @example
 * const browser = await RecorderBrowser.launch({ profile, headed: false })
 * await browser.isSignedIn()
 * const { text, error } = await browser.record('upload-pdf', fingerprint)
 * await browser.close()
 */
export class RecorderBrowser {
  /** @type {import('playwright').BrowserContext} */
  #context
  /** @type {import('playwright').Page | null} the tab the recorder's script runs in; null when nobody is signed in */
  #page

  /**
   * Use `RecorderBrowser.launch`.
   *
   * @param {import('playwright').BrowserContext} context
   * @param {import('playwright').Page | null} page a tab on the web app's host, with the recorder's script; null when signed out
   */
  constructor (context, page) {
    this.#context = context
    this.#page = page
  }

  /**
   * Launches Chrome on the profile, renews the web session through
   * reMarkable's login, and loads the recorder's script into the tab it ends
   * on, when that is the web app's host.
   *
   * @param {object} options
   * @param {string} options.profile the folder of the browser profile
   * @param {boolean} options.headed whether the window is shown
   * @returns {Promise<RecorderBrowser>}
   */
  static async launch ({ profile, headed }) {
    // The web app's Content Security Policy would refuse the recorder's script and its requests to storage.
    const context = await chromium.launchPersistentContext(profile, { channel: 'chrome', headless: !headed, bypassCSP: true, args: COOKIE_STORAGE })
    const page = context.pages()[0] ?? await context.newPage()
    await page.goto(RENEWING_URL)
    if (new URL(page.url()).host !== WEB_APP_HOST) return new RecorderBrowser(context, null)

    await page.evaluate(readFileSync(RECORDER_SCRIPT_URL, 'utf8'))
    return new RecorderBrowser(context, page)
  }

  /**
   * Opens the installed Chrome on reMarkable's sign-in, **without**
   * Playwright, in the same profile: Google's sign-in refuses a browser
   * Playwright drives. The user signs in, then presses Enter (or quits that
   * Chrome); this Chrome is then closed, and the login stays in the profile.
   *
   * @param {object} options
   * @param {string} options.profile the folder of the browser profile, not in use by another browser
   * @param {NodeJS.ReadableStream} options.input where the user presses Enter: the terminal
   * @returns {Promise<void>} once that Chrome has closed
   */
  static async signInByHand ({ profile, input }) {
    const chrome = spawn(CHROME, [`--user-data-dir=${profile}`, ...COOKIE_STORAGE, '--no-first-run', '--no-default-browser-check', SIGN_IN_URL], { stdio: 'ignore' })
    const closed = once(chrome, 'exit')
    const lines = createInterface({ input })
    try {
      await Promise.race([closed, once(lines, 'line')])
    } finally {
      lines.close()
    }
    if (chrome.exitCode !== null || chrome.signalCode !== null) return

    // SIGTERM: Chrome shuts down as on Quit, and keeps the login in the profile.
    chrome.kill('SIGTERM')
    await closed
  }

  /**
   * Whether someone is signed in to reMarkable in this browser, now that
   * `launch` has renewed the web session.
   *
   * @returns {Promise<boolean>}
   */
  async isSignedIn () {
    if (!this.#page) return false
    return this.#page.evaluate(() => globalThis.yoleoRecorder.isSignedIn())
  }

  /** @returns {Promise<string>} the fingerprint of the signed-in account's id */
  accountFingerprint () {
    return this.#page.evaluate(() => globalThis.yoleoRecorder.accountFingerprint())
  }

  /**
   * Records one scenario inside the browser, behind every safeguard.
   *
   * @param {string} scenarioName
   * @param {string} accountFingerprint from `account.local.json`
   * @returns {Promise<{ text?: string, error?: string }>} the recording's file, sanitised, or why it failed
   */
  record (scenarioName, accountFingerprint) {
    return this.#page.evaluate(([name, fingerprint]) => globalThis.yoleoRecorder.record(name, fingerprint), [scenarioName, accountFingerprint])
  }

  /** @returns {Promise<void>} */
  close () {
    return this.#context.close()
  }
}
