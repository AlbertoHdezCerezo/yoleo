import { RecorderOptions, RecorderOptionsError, USAGE } from './recorder_options.js'

/** @typedef {import('./recorder_browser.js').RecorderBrowser} RecorderBrowser */
/** @typedef {import('./account_file.js').AccountFile} AccountFile */
/** @typedef {import('./recordings_folder.js').RecordingsFolder} RecordingsFolder */

const SUCCESS = 0
/** Some scenario failed, or the replays did not pass. */
const FAILED = 1
/** Nothing was recorded: a wrong command line, or no sign-in. */
const NOT_RUN = 2

/**
 * `npm run record:cloud`: records the chosen scenarios against the reMarkable
 * cloud, writes each recording that passes into the recordings folder, and
 * replays them. It asks for a sign-in only when the reMarkable login is over,
 * in a browser it does not drive, and never with `--non-interactive`. The first run writes
 * `account.local.json` for the account signed in.
 *
 * What it prints holds scenario names, file names and why a run failed: no
 * cookie, account id or name of the account's own items.
 *
 * @example
 * const cli = new RecorderCli({ launchBrowser, signInByHand, accountFile, recordingsFolder, replay, print: console.log })
 * process.exitCode = await cli.run(process.argv.slice(2))
 */
export class RecorderCli {
  /** @type {(options: { profile: string, headed: boolean }) => Promise<RecorderBrowser>} */
  #launchBrowser
  /** @type {(options: { profile: string }) => Promise<void>} */
  #signInByHand
  /** @type {AccountFile} */
  #accountFile
  /** @type {RecordingsFolder} */
  #recordingsFolder
  /** @type {() => number} */
  #replay
  /** @type {(line: string) => void} */
  #print

  /**
   * @param {object} dependencies
   * @param {(options: { profile: string, headed: boolean }) => Promise<RecorderBrowser>} dependencies.launchBrowser
   * @param {(options: { profile: string }) => Promise<void>} dependencies.signInByHand opens a browser
   *   without automation on the sign-in, and resolves once the user is done and it has closed
   * @param {AccountFile} dependencies.accountFile
   * @param {RecordingsFolder} dependencies.recordingsFolder
   * @param {() => number} dependencies.replay runs `npm run test:integration`, and returns its exit code
   * @param {(line: string) => void} dependencies.print
   */
  constructor ({ launchBrowser, signInByHand, accountFile, recordingsFolder, replay, print }) {
    this.#launchBrowser = launchBrowser
    this.#signInByHand = signInByHand
    this.#accountFile = accountFile
    this.#recordingsFolder = recordingsFolder
    this.#replay = replay
    this.#print = print
  }

  /**
   * @param {string[]} args the command line, after the script's name
   * @returns {Promise<number>} the exit code: 0 when everything chosen was recorded and replays; 1 when something failed; 2 when nothing was recorded
   */
  async run (args) {
    let options
    try {
      options = RecorderOptions.fromArgs(args)
    } catch (error) {
      if (!(error instanceof RecorderOptionsError)) throw error
      this.#print(`${error.message}\n\n${USAGE}`)
      return NOT_RUN
    }

    if (options.helping) {
      this.#print(USAGE)
      return SUCCESS
    }
    if (options.listing) {
      options.scenarioNames.forEach((name) => this.#print(name))
      return SUCCESS
    }
    return this.#record(options)
  }

  async #record (options) {
    const browser = await this.#signedInBrowser(options)
    if (!browser) return NOT_RUN

    let saved
    try {
      const fingerprint = await this.#recordedAccount(browser)
      // Only once signed in: a run that cannot record keeps the recordings there are.
      if (options.refreshingAll) this.#print(`recording every scenario again: ${this.#recordingsFolder.clear()} old recording(s) deleted`)
      saved = await options.scenarioNames.reduce(
        async (previous, name) => [...await previous, await this.#recordAndSave(browser, name, fingerprint)],
        Promise.resolve([])
      )
    } finally {
      await browser.close()
    }

    const failed = saved.filter((done) => !done).length
    if (failed < saved.length) {
      this.#print('replaying the recordings: npm run test:integration')
      if (this.#replay() !== SUCCESS) return FAILED
    }
    return failed > 0 ? FAILED : SUCCESS
  }

  // A browser signed in to reMarkable, renewing the login silently if it can; asks for a sign-in otherwise. Null when there is none.
  async #signedInBrowser ({ profile, headed, interactive }) {
    const browser = await this.#checkedBrowser({ profile, headed })
    if (browser !== false) return browser
    if (!interactive) {
      this.#print('the reMarkable login is over: run npm run record:cloud once without --non-interactive, and sign in')
      return null
    }

    this.#print([
      'The reMarkable login is over (or this is the first run). A browser window opened on reMarkable\'s sign-in:',
      '  1. sign in there as you usually do, Google included;',
      '  2. once you see your reMarkable library, press Enter here: that Chrome closes.',
      'The recording then goes on without a window. Waiting…'
    ].join('\n'))
    try {
      await this.#signInByHand({ profile })
    } catch (error) {
      this.#print(`could not open Google Chrome to sign in (${error.message}): nothing recorded`)
      return null
    }
    const signedIn = await this.#checkedBrowser({ profile, headed })
    if (signedIn === false) this.#print('still not signed in to reMarkable: nothing recorded')
    return signedIn || null
  }

  // The browser when signed in; false, closed, when not; null, closed, when the login could not be checked.
  async #checkedBrowser ({ profile, headed }) {
    let browser
    let signedIn
    try {
      browser = await this.#launchBrowser({ profile, headed })
      signedIn = await browser.isSignedIn()
    } catch (error) {
      await browser?.close()
      // The first line: Playwright appends its whole call log.
      this.#print(`could not check the reMarkable login (${error.message.split('\n')[0]}): nothing recorded`)
      return null
    }
    if (signedIn) return browser

    await browser.close()
    return false
  }

  // The account recordings are made on: account.local.json's, or, on the first run, the one signed in.
  async #recordedAccount (browser) {
    const known = this.#accountFile.fingerprint()
    if (known) return known

    const fingerprint = await browser.accountFingerprint()
    this.#accountFile.save(fingerprint)
    this.#print('first run: recordings are made on this account only from now on (tools/recorder/account.local.json)')
    return fingerprint
  }

  // Whether the scenario was recorded and written.
  async #recordAndSave (browser, name, fingerprint) {
    this.#print(`${name}: recording…`)
    const { text, error } = await browser.record(name, fingerprint)
    if (error) {
      this.#print(`${name}: failed (${error}); nothing written`)
      return false
    }

    try {
      this.#recordingsFolder.save(name, text)
    } catch (leak) {
      this.#print(`${name}: failed (${leak.name}: ${leak.message})`)
      return false
    }
    this.#print(`${name}: written to recordings/${name}.json`)
    return true
  }
}
