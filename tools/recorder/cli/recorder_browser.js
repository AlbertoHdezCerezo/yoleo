import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

/** The recorder extension, as `extension build tools/recorder` writes it. */
const EXTENSION_URL = new URL('../dist/chromium/', import.meta.url)

/** Where the user signs in: the web app, which sends a signed-out visitor to reMarkable's login. */
const SIGN_IN_URL = 'https://app.remarkable.com/'

/**
 * The id Chromium gives an extension with this manifest `key`: the first 16
 * bytes of the SHA-256 of the key, each hex digit written as a letter from
 * `a` (0) to `p` (15). The recorder's manifest holds a key so its page has a
 * known address.
 *
 * @param {string} key the manifest's `key`: a public key, base64
 * @returns {string}
 */
export function extensionIdFrom (key) {
  const digest = createHash('sha256').update(Buffer.from(key, 'base64')).digest('hex').slice(0, 32)
  return [...digest].map((digit) => String.fromCharCode('a'.charCodeAt(0) + parseInt(digit, 16))).join('')
}

/**
 * Playwright's Chromium with the recorder extension loaded, in a profile that
 * keeps the reMarkable login between runs, and the extension's page open.
 * Everything that needs the login runs inside that page (`recorder.js`):
 * the cookie never reaches Node.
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
  /** @type {import('playwright').Page} the extension's page */
  #page

  /**
   * Use `RecorderBrowser.launch`.
   *
   * @param {import('playwright').BrowserContext} context
   * @param {import('playwright').Page} page the extension's page, open
   */
  constructor (context, page) {
    this.#context = context
    this.#page = page
  }

  /**
   * @param {object} options
   * @param {string} options.profile the folder of the browser profile
   * @param {boolean} options.headed whether the window is shown
   * @returns {Promise<RecorderBrowser>}
   */
  static async launch ({ profile, headed }) {
    const extension = fileURLToPath(EXTENSION_URL)
    const { key } = JSON.parse(readFileSync(new URL('manifest.json', EXTENSION_URL), 'utf8'))
    // Playwright's own Chromium: Chrome ignores --load-extension since version 137.
    const context = await chromium.launchPersistentContext(profile, {
      channel: 'chromium',
      headless: !headed,
      args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`]
    })
    const page = await context.newPage()
    await page.goto(`chrome-extension://${extensionIdFrom(key)}/options/index.html`)
    return new RecorderBrowser(context, page)
  }

  /**
   * Opens Playwright's Chromium on reMarkable's sign-in, **without**
   * Playwright: a browser it drives is refused by Google's sign-in, which
   * reMarkable's login may use. It shares the profile, so the login stays for
   * the runs that follow; the user signs in, then quits the browser.
   *
   * @param {object} options
   * @param {string} options.profile the folder of the browser profile, not in use by another browser
   * @returns {Promise<void>} once the browser has quit
   */
  static async signInByHand ({ profile }) {
    // The same cookie storage as Playwright's launches (a stand-in keychain), or neither could read the other's login.
    const storage = ['--use-mock-keychain', '--password-store=basic']
    const browser = spawn(chromium.executablePath(), [`--user-data-dir=${profile}`, ...storage, '--no-first-run', '--no-default-browser-check', SIGN_IN_URL], { stdio: 'ignore' })
    await once(browser, 'exit')
  }

  /**
   * Whether someone is signed in to reMarkable in this browser, renewing the
   * web session silently first when it is over, as YoLeo does.
   *
   * @returns {Promise<boolean>}
   */
  isSignedIn () {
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
