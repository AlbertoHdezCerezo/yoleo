import { ProtocolError } from './errors.js'

/**
 * @typedef {object} LibraryChangeJson a change as plain data, which any extension page can send and read back
 * @property {number} generation
 * @property {string[]} changedIds
 * @property {string[]} deletedIds
 * @property {boolean} complete
 */

/**
 * A change to the user's reMarkable library, as EventsApi reports it: a
 * **hint** to check again, not a full account. The cloud can merge changes
 * close together into one event, or not send one at all, so the reliable
 * answer stays the generation and re-reading YoLeo's own documents by id.
 *
 * - `generation`: the library's generation after the change;
 * - `changedIds`: items the cloud says were created, renamed, moved or trashed;
 * - `deletedIds`: items deleted for good (a folder with everything in it);
 * - `complete`: false when YoLeo may have missed changes (it was not
 *   listening while the generation grew): the ids are then empty, and the
 *   caller checks everything it holds.
 *
 * The ids are only ever compared with ids YoLeo already holds, never used to
 * read anything else (SH-6), and never logged.
 *
 * @example
 * const change = LibraryChange.fromRawText('{"latestGeneration":1796297747801378,"entriesChanged":["3de9…"]}')
 * change.changedIds   // ['3de9…']
 * change.complete     // true
 */
export class LibraryChange {
  /**
   * @param {object} change
   * @param {number} change.generation the library's generation after the change
   * @param {string[]} change.changedIds created, renamed, moved or trashed
   * @param {string[]} change.deletedIds deleted for good
   * @param {boolean} change.complete false when changes may have been missed
   */
  constructor ({ generation, changedIds, deletedIds, complete }) {
    /** @type {number} */
    this.generation = generation
    /** @type {readonly string[]} */
    this.changedIds = Object.freeze([...changedIds])
    /** @type {readonly string[]} */
    this.deletedIds = Object.freeze([...deletedIds])
    /** @type {boolean} */
    this.complete = complete
    Object.freeze(this)
  }

  /**
   * The change a `libUpdateV2` event announces, from its data:
   * `{ latestGeneration, entriesChanged }` or `{ latestGeneration, entriesDeleted }`.
   *
   * @param {string} text the event's data
   * @returns {LibraryChange} a complete change
   * @throws {ProtocolError} when the event is not one YoLeo can read (SH-8)
   */
  static fromRawText (text) {
    const json = LibraryChange.#validateEventIsJson(text)
    LibraryChange.#validateEventIsAnObject(json)
    LibraryChange.#validateGenerationIsAWholeNumber(json)
    LibraryChange.#validateEventNamesChangedOrDeletedEntries(json)
    LibraryChange.#validateEntriesAreListsOfIds(json)

    const { latestGeneration, entriesChanged = [], entriesDeleted = [] } = json
    return new LibraryChange({ generation: latestGeneration, changedIds: entriesChanged, deletedIds: entriesDeleted, complete: true })
  }

  /** @returns {LibraryChangeJson} the change as plain data, for messages between extension pages */
  toJSON () {
    return { generation: this.generation, changedIds: [...this.changedIds], deletedIds: [...this.deletedIds], complete: this.complete }
  }

  static #validateEventIsJson (text) {
    try {
      return JSON.parse(text)
    } catch {
      // No cause: the parser's message quotes the event, whose ids are never logged.
      throw LibraryChange.#unreadable('not JSON')
    }
  }

  static #validateEventIsAnObject (json) {
    if (json === null || typeof json !== 'object' || Array.isArray(json)) throw LibraryChange.#unreadable('not an object')
  }

  static #validateGenerationIsAWholeNumber ({ latestGeneration }) {
    if (!Number.isSafeInteger(latestGeneration)) throw LibraryChange.#unreadable('latestGeneration is not a whole number')
  }

  static #validateEventNamesChangedOrDeletedEntries ({ entriesChanged, entriesDeleted }) {
    if (entriesChanged === undefined && entriesDeleted === undefined) {
      throw LibraryChange.#unreadable('neither entriesChanged nor entriesDeleted')
    }
  }

  static #validateEntriesAreListsOfIds (json) {
    ['entriesChanged', 'entriesDeleted']
      .filter((key) => json[key] !== undefined)
      .forEach((key) => {
        const ids = json[key]
        if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string' && id !== '')) {
          throw LibraryChange.#unreadable(`${key} is not a list of ids`)
        }
      })
  }

  static #unreadable (why) {
    return new ProtocolError(`libUpdateV2: unreadable event (${why})`)
  }
}
