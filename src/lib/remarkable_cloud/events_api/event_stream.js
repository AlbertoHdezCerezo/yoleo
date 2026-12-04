/**
 * @typedef {object} ServerSentEvent one event of the stream
 * @property {string} type its `event:` field (`'libUpdateV2'`); `'message'` when it has none
 * @property {string} data its `data:` lines, joined with line breaks
 */

/** A line break, as server-sent events allow them. */
const LINE_BREAK = /\r\n|\r|\n/

/** The type of an event that names none, as the standard says. */
const DEFAULT_TYPE = 'message'

/**
 * Reads the text of a server-sent events stream into events, as it arrives:
 * the text comes in chunks that can end anywhere, in the middle of a line or
 * between the two characters of a `\r\n`, so what is not a whole line yet is
 * kept for the next chunk. It follows the text/event-stream format: an empty
 * line ends an event; `event:` names it and `data:` lines are its data;
 * comments (`:`) and other fields (`id:`, `retry:`) are left out; an event
 * with no data is not dispatched.
 *
 * @example
 * const eventStream = new EventStream()
 * eventStream.push('event: libUpdate\ndata: 179629')   // []
 * eventStream.push('6310992930\n\n')                    // [{ type: 'libUpdate', data: '1796296310992930' }]
 */
export class EventStream {
  /** @type {string} text after the last whole line */
  #pending = ''
  /** @type {string | null} the event being read: its type, when named */
  #type = null
  /** @type {string[]} the event being read: its data lines */
  #data = []

  /**
   * Reads the next chunk of the stream.
   *
   * @param {string} text the chunk, decoded
   * @returns {ServerSentEvent[]} the events the chunk completes, in order
   */
  push (text) {
    const buffered = this.#pending + text
    // A final `\r` may be the first half of a `\r\n`: kept until the next chunk says.
    const whole = buffered.endsWith('\r') ? buffered.slice(0, -1) : buffered
    const lines = whole.split(LINE_BREAK)
    this.#pending = lines.pop() + buffered.slice(whole.length)

    return lines.flatMap((line) => this.#read(line))
  }

  #read (line) {
    if (line === '') return this.#dispatch()

    const colon = line.indexOf(':')
    const field = colon === -1 ? line : line.slice(0, colon)
    const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '')

    if (field === 'event') this.#type = value
    if (field === 'data') this.#data.push(value)
    return []
  }

  #dispatch () {
    const event = { type: this.#type || DEFAULT_TYPE, data: this.#data.join('\n') }
    const dispatched = this.#data.length === 0 ? [] : [event]
    this.#type = null
    this.#data = []
    return dispatched
  }
}
