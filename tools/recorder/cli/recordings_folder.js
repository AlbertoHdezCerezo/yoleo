import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { leaksIn } from '../../../test/support/remarkable_cloud/sanitise_recording.js'
import { SafeguardError } from '../safeguards.js'

/**
 * Where recordings are written, one `<scenario>.json` each:
 * `test/fixtures/remarkable_cloud/recordings/`. A recording is checked
 * again for leaks here, in Node, before it is written: the browser checked
 * it already, and nothing that leaks reaches the disk either way (SE-5).
 *
 * @example
 * const folder = new RecordingsFolder(new URL('../../../test/fixtures/remarkable_cloud/recordings/', import.meta.url))
 * folder.save('upload-pdf', text)
 */
export class RecordingsFolder {
  /** @type {URL} */
  #url

  /** @param {URL} url the folder, ending in `/` */
  constructor (url) {
    this.#url = url
  }

  /**
   * @param {string} scenarioName
   * @param {string} text the recording's file, sanitised, as the recorder gave it
   * @returns {URL} where it was written
   * @throws {SafeguardError} when the recording still holds something shaped like a secret; nothing is written
   */
  save (scenarioName, text) {
    this.#validateNothingLeaks(text)

    mkdirSync(this.#url, { recursive: true })
    const file = new URL(`${scenarioName}.json`, this.#url)
    writeFileSync(file, text)
    return file
  }

  /**
   * Deletes every recording (`*.json`), so a full run records every request
   * again and leaves no recording whose scenario is gone.
   *
   * @returns {number} how many were deleted
   */
  clear () {
    if (!existsSync(this.#url)) return 0

    const recordings = readdirSync(this.#url).filter((name) => name.endsWith('.json'))
    recordings.forEach((name) => rmSync(new URL(name, this.#url)))
    return recordings.length
  }

  #validateNothingLeaks (text) {
    const leaks = leaksIn(JSON.parse(text))
    if (leaks.length > 0) throw new SafeguardError(`not written, the recording still holds: ${leaks.join('; ')}`)
  }
}
