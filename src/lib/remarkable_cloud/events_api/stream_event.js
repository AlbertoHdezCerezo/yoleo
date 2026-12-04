import { LibraryChange } from './library_change.js'

/** The type of an event that names none, as the standard says. */
const DEFAULT_TYPE = 'message'

/** The event that announces a change, with its generation and the items it touched. */
const LIBRARY_UPDATE = 'libUpdateV2'
/** `libUpdate` repeats the change as a bare number; `timeout` keeps the stream alive. */
const IGNORED_TYPES = ['libUpdate', 'timeout']

/**
 * One event of the library's event stream, as `EventStreamParser` reads it:
 * its type and its data, still as text. It knows which kind of event it is,
 * and reads the change a `libUpdateV2` announces. See PROTOCOL.md, "Events".
 *
 * @example
 * const event = new StreamEvent({ type: 'libUpdateV2', data: '{"latestGeneration":1796297747801378,"entriesChanged":["3de9…"]}' })
 * event.isLibraryUpdate     // true
 * event.toLibraryChange()   // LibraryChange { generation: 1796297747801378, changedIds: ['3de9…'], … }
 * new StreamEvent({ data: '1' }).type   // 'message'
 */
export class StreamEvent {
  /**
   * @param {object} event
   * @param {string | null} [event.type] its `event:` field; `'message'` when it names none
   * @param {string} event.data its `data:` lines, joined with line breaks
   */
  constructor ({ type, data }) {
    /** @type {string} */
    this.type = type || DEFAULT_TYPE
    /** @type {string} */
    this.data = data
    Object.freeze(this)
  }

  /** @returns {boolean} a `libUpdateV2`: a change, with its generation and the items it touched */
  get isLibraryUpdate () {
    return this.type === LIBRARY_UPDATE
  }

  /** @returns {boolean} a `libUpdate` (the same change as a bare number) or a `timeout` (a keep-alive) */
  get isIgnored () {
    return IGNORED_TYPES.includes(this.type)
  }

  /**
   * The change a `libUpdateV2` announces.
   *
   * @returns {LibraryChange}
   * @throws {ProtocolError} when the data is not a change YoLeo can read (SH-8)
   */
  toLibraryChange () {
    return LibraryChange.fromRawText(this.data)
  }
}
