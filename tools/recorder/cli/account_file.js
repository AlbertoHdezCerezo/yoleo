import { existsSync, readFileSync, writeFileSync } from 'node:fs'

/**
 * `tools/recorder/account.local.json`, git-ignored: the fingerprint (the
 * SHA-256 of the id) of the account recordings are made on. The first run
 * writes it for the account signed in; every run after it records only on
 * that account. Delete it to record on another one.
 *
 * @example
 * const accountFile = new AccountFile(new URL('../account.local.json', import.meta.url))
 * accountFile.fingerprint()          // undefined before the first run
 * accountFile.save(fingerprint)
 */
export class AccountFile {
  /** @type {URL} */
  #url

  /** @param {URL} url where the file is */
  constructor (url) {
    this.#url = url
  }

  /** @returns {string | undefined} the fingerprint, or undefined when there is no file yet */
  fingerprint () {
    if (!existsSync(this.#url)) return undefined
    return JSON.parse(readFileSync(this.#url, 'utf8')).accountFingerprint
  }

  /** @param {string} fingerprint the signed-in account's, from the browser */
  save (fingerprint) {
    writeFileSync(this.#url, `${JSON.stringify({ accountFingerprint: fingerprint }, null, 2)}\n`)
  }
}
