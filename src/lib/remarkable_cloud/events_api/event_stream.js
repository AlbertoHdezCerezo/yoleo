import { SIGNED_OUT } from '../web_api/errors.js'
import { AccessLostError, NetworkError, ProtocolError, eventsApiErrorFrom } from './errors.js'
import { EventStreamParser } from './event_stream_parser.js'

/** @typedef {import('../web_api/http/client.js').HttpClient} HttpClient */
/** @typedef {import('../web_api/session.js').Session} Session */
/** @typedef {import('./stream_event.js').StreamEvent} StreamEvent */

/** Where the web app asks for a new address of the event stream. */
const ADDRESS_URL = 'https://app.remarkable.com/api/events/url'
const ADDRESS_LABEL = 'GET events address'
const STREAM_LABEL = 'events stream'

/** The only host the manifest lets YoLeo read the stream from (SE-6): another region is added on purpose. */
const STREAM_HOST = 'web.eu.tectonic.remarkable.com'

const OK = 200
const UNAUTHORIZED = 401
/** What the stream answers an address already used. */
const FORBIDDEN = 403
const FIRST_SERVER_ERROR = 500

/**
 * One open stream of the library's events, read one event at a time. Each
 * stream address works only once, so `open` asks for a new one every time,
 * with the web login, then reads the stream without it: the address alone is
 * the key. The address goes straight from the answer into the request, and
 * is never kept, returned or put in a message (SE-5).
 *
 * The stream lasts until the server ends it, it breaks off, or it is closed;
 * it has no timeout. See PROTOCOL.md, "Events".
 *
 * @example
 * const stream = await EventStream.open({ httpClient, session, fetch })
 * while (stream.isOpen) {
 *   const event = await stream.listenToNextEvent()   // null once the stream has ended
 *   if (event) …
 * }
 */
export class EventStream {
  /** @type {ReadableStreamDefaultReader<string>} the stream's text, as it arrives */
  #reader
  #parser = new EventStreamParser()
  /** @type {StreamEvent[]} events read, not handed out yet: one piece of text can hold several */
  #unread = []
  #open = true

  /**
   * Use `EventStream.open`.
   *
   * @param {ReadableStream<Uint8Array>} body the stream's answer
   */
  constructor (body) {
    this.#reader = body.pipeThrough(new TextDecoderStream()).getReader()
  }

  /**
   * Asks for a new stream address and opens the stream on it. Signed out
   * (401), the web session is renewed once and the address asked for again.
   * What the web clients throw comes out as the EventsApi error of its kind.
   *
   * @param {object} dependencies
   * @param {HttpClient} dependencies.httpClient asks for the address, with the web login
   * @param {Session} dependencies.session renews the web session
   * @param {typeof fetch} dependencies.fetch opens the stream
   * @returns {Promise<EventStream>}
   * @throws {NetworkError} no answer, or the stream answered 403 or 5xx: worth trying again
   * @throws {AccessLostError} still signed out after renewing the web session
   * @throws {ProtocolError} an answer YoLeo does not understand, or an address on a host it may not reach
   */
  static async open ({ httpClient, session, fetch }) {
    try {
      const address = await EventStream.#newAddress(httpClient, session)
      return new EventStream(await EventStream.#connect(fetch, address))
    } catch (error) {
      throw eventsApiErrorFrom(error)
    }
  }

  /** @returns {boolean} false once the server has ended the stream, it has broken off, or it was closed */
  get isOpen () {
    return this.#open
  }

  /**
   * Waits for the stream's next event, for as long as the server takes to send it.
   *
   * @returns {Promise<StreamEvent | null>} the event; null once the stream is no longer open
   * @throws {NetworkError} the stream broke off
   */
  async listenToNextEvent () {
    while (this.#unread.length === 0) {
      if (!this.#open) return null
      this.#unread.push(...this.#parser.appendStreamText(await this.#nextText()))
    }
    return this.#unread.shift()
  }

  /**
   * Stops reading: what was not read yet is dropped.
   *
   * @returns {Promise<void>}
   */
  async close () {
    if (!this.#open) return

    this.#open = false
    this.#unread = []
    // Cancelling a stream that already broke off fails, and changes nothing.
    await this.#reader.cancel().catch(() => undefined)
  }

  // The next piece of text; empty once the stream has ended.
  async #nextText () {
    let result
    try {
      result = await this.#reader.read()
    } catch (error) {
      this.#open = false
      throw new NetworkError(`${STREAM_LABEL}: broke off (${error.name})`, { cause: error })
    }

    if (result.done) this.#open = false
    return result.done ? '' : result.value
  }

  static async #newAddress (httpClient, session) {
    const response = await EventStream.#requestAddress(httpClient)
    if (response.status !== UNAUTHORIZED) return EventStream.#addressFrom(response)

    await session.renew()
    const responseAfterRenewal = await EventStream.#requestAddress(httpClient)
    if (responseAfterRenewal.status !== UNAUTHORIZED) return EventStream.#addressFrom(responseAfterRenewal)

    throw new AccessLostError(`${ADDRESS_LABEL}: still signed out after renewing the web session`, { reason: SIGNED_OUT })
  }

  static #requestAddress (httpClient) {
    return httpClient.send({ label: ADDRESS_LABEL, url: ADDRESS_URL })
  }

  static async #addressFrom (response) {
    if (response.status !== OK) throw new ProtocolError(`${ADDRESS_LABEL}: HTTP ${response.status}`)

    const json = await response.json()
    const address = EventStream.#validateAddressIsAnHttpsAddress(json?.sseUrl)
    EventStream.#validateAddressIsOnTheStreamHost(address)
    return address.href
  }

  static #validateAddressIsAnHttpsAddress (sseUrl) {
    const address = URL.canParse(sseUrl) ? new URL(sseUrl) : null
    if (address?.protocol !== 'https:') throw new ProtocolError(`${ADDRESS_LABEL}: unexpected answer (sseUrl is not an HTTPS address)`)
    return address
  }

  static #validateAddressIsOnTheStreamHost ({ host }) {
    if (host !== STREAM_HOST) throw new ProtocolError(`events are served from a host YoLeo may not reach (${host})`)
  }

  // Without the web login, and with no timeout: the stream lasts until it ends or is closed.
  static async #connect (fetch, address) {
    let response
    try {
      response = await fetch(address, { credentials: 'omit', headers: { accept: 'text/event-stream' } })
    } catch (error) {
      throw new NetworkError(`${STREAM_LABEL}: no answer (${error.name})`, { cause: error })
    }

    if (response.status === OK) return response.body
    if (response.status === FORBIDDEN || response.status >= FIRST_SERVER_ERROR) throw new NetworkError(`${STREAM_LABEL}: HTTP ${response.status}`)
    throw new ProtocolError(`${STREAM_LABEL}: HTTP ${response.status}`)
  }
}
