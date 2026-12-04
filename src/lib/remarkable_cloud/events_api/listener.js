import { LOG_CONTEXT } from '../log_context.js'
import { SIGNED_OUT } from '../web_api/errors.js'
import { GraphqlClient } from '../web_api/graphql/client.js'
import { OperationsRegistry } from '../web_api/graphql/operations_registry.js'
import { HttpClient } from '../web_api/http/client.js'
import { Session } from '../web_api/session.js'
import { AccessLostError, NetworkError, ProtocolError, eventsApiErrorFrom } from './errors.js'
import { EventStream } from './event_stream.js'
import { LibraryChange } from './library_change.js'

/** @typedef {import('../../logging/logger.js').Logger} Logger */

/** Where the web app asks for a new address of the event stream. */
const ADDRESS_URL = 'https://app.remarkable.com/api/events/url'
const ADDRESS_LABEL = 'GET events address'
const STREAM_LABEL = 'events stream'

/** The only host the manifest lets YoLeo read the stream from (SE-6): another region is added on purpose. */
const STREAM_HOST = 'web.eu.tectonic.remarkable.com'

/** The event that announces a change, with its generation and the items it touched. */
const LIBRARY_UPDATE = 'libUpdateV2'
/** `libUpdate` repeats the change as a bare number; `timeout` keeps the stream alive. */
const IGNORED_EVENTS = ['libUpdate', 'timeout']

/** The generation comes with any page of the files list; the web app asks for one item. */
const GENERATION_INPUT = { limit: 1 }

/** The wait before connecting again after a stream ends, and the first after a failed attempt. */
const FIRST_WAIT_MS = 1000
/** The longest wait between failed attempts. */
const LONGEST_WAIT_MS = 60_000

const OK = 200
const UNAUTHORIZED = 401
/** What the stream answers an address already used: a new one is asked for. */
const FORBIDDEN = 403
const FIRST_SERVER_ERROR = 500

const seconds = (ms) => Math.round(ms / 1000)

/**
 * Listens to the web API's server-sent events and reports each change to
 * the library, reconnecting on its own until it is closed. Built and started
 * by `EventsApi.listen`; see its doc comment for what a change means.
 *
 * Each connection asks for a new stream address (each works once), reads
 * the stream without the web login (the address alone is the key), then
 * reads the library's generation: the first time, it is where listening
 * starts; after a reconnection, a generation that grew while YoLeo was not
 * listening is reported as a change that is not complete. A failed attempt
 * is tried again after 1 s, 2 s, 4 s… up to 60 s; a stream that ends is
 * reconnected after 1 s. Only what retrying cannot fix (signed out for good,
 * an answer YoLeo does not understand) stops it and reaches `onError`.
 *
 * Closing aborts every request under way through the `fetch` it was given,
 * so nothing is sent and nothing is called after it.
 *
 * @example
 * const listener = new EventsListener({ logger, fetch, onChange, onError })
 * listener.start()
 * await listener.close()
 */
export class EventsListener {
  /** @type {Logger} */
  #logger
  /** @type {(change: LibraryChange) => void} */
  #onChange
  /** @type {(error: Error) => void} */
  #onError
  /** @type {typeof fetch} sends every request, and aborts it on close */
  #fetch
  /** @type {HttpClient} */
  #httpClient
  /** @type {Session} */
  #session
  /** @type {GraphqlClient} */
  #graphqlClient
  /** @type {AbortController} aborted on close, or when listening stops for good */
  #closing = new AbortController()
  /** @type {number | null} the library's generation seen last; null before the first connection (private: #39) */
  #generation = null
  /** @type {number} attempts that failed since the last connection */
  #failedAttempts = 0

  /**
   * @param {object} dependencies
   * @param {Logger} dependencies.logger
   * @param {typeof fetch} dependencies.fetch sends the requests
   * @param {(change: LibraryChange) => void} dependencies.onChange called with each change
   * @param {(error: Error) => void} dependencies.onError called once, when listening stops on its own
   */
  constructor ({ logger, fetch, onChange, onError }) {
    this.#logger = logger
    this.#onChange = onChange
    this.#onError = onError
    // Called unbound: the browser's fetch refuses any `this` but the global one.
    this.#fetch = (url, init = {}) => fetch(url, { ...init, signal: this.#signalWith(init.signal) })
    this.#httpClient = new HttpClient({ logger, fetch: this.#fetch })
    this.#session = new Session({ httpClient: this.#httpClient, logger })
    this.#graphqlClient = new GraphqlClient({ httpClient: this.#httpClient, session: this.#session, logger })
  }

  /** Starts listening, in the background: what happens next reaches `onChange` and `onError`. */
  start () {
    this.#listen().catch((error) => this.#stop(error))
  }

  /**
   * Stops listening: the stream and any request or wait under way are
   * aborted, and neither `onChange` nor `onError` is called after it.
   *
   * @returns {Promise<void>}
   */
  async close () {
    if (this.#closed) return

    this.#closing.abort()
    this.#logger.info('events: stopped listening', LOG_CONTEXT)
  }

  get #closed () {
    return this.#closing.signal.aborted
  }

  #signalWith (signal) {
    return signal ? AbortSignal.any([signal, this.#closing.signal]) : this.#closing.signal
  }

  async #listen () {
    // One pass per connection, however it ends, until closed or stopped.
    while (!this.#closed) {
      const waitMs = await this.#connectAndRead()
      await this.#wait(waitMs)
    }
  }

  // Connects, reads the stream until it ends, and returns how long to wait before connecting again.
  async #connectAndRead () {
    let body
    try {
      body = await this.#connect()
    } catch (error) {
      return this.#afterAFailedAttempt(error)
    }

    this.#failedAttempts = 0
    const openedAt = Date.now()
    try {
      await this.#read(body)
    } catch (error) {
      this.#throwUnlessRetryable(error)
    }

    if (!this.#closed) {
      this.#logger.warn(`events: stream ended after ${seconds(Date.now() - openedAt)} s; reconnecting in ${seconds(FIRST_WAIT_MS)} s`, LOG_CONTEXT)
    }
    return FIRST_WAIT_MS
  }

  // Opens a new stream, then catches up on what changed while not listening.
  async #connect () {
    const seenBefore = this.#generation
    const body = await this.#openStream(await this.#streamAddress())

    try {
      await this.#catchUp(seenBefore)
    } catch (error) {
      // Cancelling a stream that already broke off fails, and changes nothing.
      await body.cancel().catch(() => undefined)
      throw error
    }
    return body
  }

  #afterAFailedAttempt (error) {
    this.#throwUnlessRetryable(error)
    if (this.#closed) return 0

    this.#failedAttempts += 1
    const waitMs = Math.min(FIRST_WAIT_MS * 2 ** (this.#failedAttempts - 1), LONGEST_WAIT_MS)
    this.#logger.warn(`events: could not connect (${eventsApiErrorFrom(error).message}); trying again in ${seconds(waitMs)} s`, LOG_CONTEXT)
    return waitMs
  }

  #throwUnlessRetryable (error) {
    const eventsError = eventsApiErrorFrom(error)
    if (!this.#closed && !eventsError.retryable) throw eventsError
  }

  // A new address: each works only once. Signed out (401), the web session is renewed once.
  async #streamAddress () {
    const response = await this.#requestAddress()
    if (response.status !== UNAUTHORIZED) return this.#addressFrom(response)

    await this.#session.renew()
    const responseAfterRenewal = await this.#requestAddress()
    if (responseAfterRenewal.status !== UNAUTHORIZED) return this.#addressFrom(responseAfterRenewal)

    throw new AccessLostError(`${ADDRESS_LABEL}: still signed out after renewing the web session`, { reason: SIGNED_OUT })
  }

  #requestAddress () {
    return this.#httpClient.send({ label: ADDRESS_LABEL, url: ADDRESS_URL })
  }

  async #addressFrom (response) {
    if (response.status !== OK) throw new ProtocolError(`${ADDRESS_LABEL}: HTTP ${response.status}`)

    const json = await response.json()
    const address = this.#validateAddressIsAnHttpsAddress(json?.sseUrl)
    this.#validateAddressIsOnTheStreamHost(address)
    return address.href
  }

  // The address is never put in a message: it is the only key to the stream (SE-5).
  #validateAddressIsAnHttpsAddress (sseUrl) {
    const address = URL.canParse(sseUrl) ? new URL(sseUrl) : null
    if (address?.protocol !== 'https:') throw new ProtocolError(`${ADDRESS_LABEL}: unexpected answer (sseUrl is not an HTTPS address)`)
    return address
  }

  #validateAddressIsOnTheStreamHost ({ host }) {
    if (host !== STREAM_HOST) throw new ProtocolError(`events are served from a host YoLeo may not reach (${host})`)
  }

  // Read without the web login: the address alone is the key. No timeout: it lasts until it ends or is closed.
  async #openStream (address) {
    const fetch = this.#fetch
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

  async #catchUp (seenBefore) {
    const { generation } = await this.#graphqlClient.run(OperationsRegistry.LIBRARY_GENERATION, GENERATION_INPUT)

    if (seenBefore === null) {
      this.#generation = generation
      this.#logger.info(`events: listening from generation ${generation}`, LOG_CONTEXT)
      return
    }

    this.#generation = Math.max(seenBefore, generation)
    if (generation <= seenBefore) {
      this.#logger.info('events: reconnected; nothing changed while not listening', LOG_CONTEXT)
      return
    }

    this.#logger.info('events: reconnected; generation grew while not listening (complete: false)', LOG_CONTEXT)
    this.#report(new LibraryChange({ generation, changedIds: [], deletedIds: [], complete: false }))
  }

  async #read (body) {
    const eventStream = new EventStream()
    // A stream is read as it arrives, for as long as it lasts.
    for await (const text of this.#chunksOf(body)) {
      eventStream.push(text).forEach((event) => this.#handle(event))
    }
  }

  // The stream's text; what breaks it off is a NetworkError, while what handling an event throws passes through.
  async * #chunksOf (body) {
    try {
      yield * body.pipeThrough(new TextDecoderStream())
    } catch (error) {
      throw new NetworkError(`${STREAM_LABEL}: broke off (${error.name})`, { cause: error })
    }
  }

  #handle ({ type, data }) {
    if (IGNORED_EVENTS.includes(type)) return
    if (type !== LIBRARY_UPDATE) {
      this.#logger.warn(`events: unknown event ${JSON.stringify(type)} ignored`, LOG_CONTEXT)
      return
    }

    const change = LibraryChange.fromRawText(data)
    this.#generation = Math.max(this.#generation, change.generation)
    this.#logger.info(`events: change at generation ${change.generation} (${change.changedIds.length} changed, ${change.deletedIds.length} deleted)`, LOG_CONTEXT)
    this.#report(change)
  }

  #report (change) {
    if (!this.#closed) this.#onChange(change)
  }

  #stop (error) {
    if (this.#closed) return

    const eventsError = eventsApiErrorFrom(error)
    this.#closing.abort()
    this.#logger.error(`events: ${eventsError.message}; stopped`, LOG_CONTEXT)
    this.#onError(eventsError)
  }

  #wait (ms) {
    return new Promise((resolve) => {
      const signal = this.#closing.signal
      const onClose = () => {
        clearTimeout(timer)
        resolve()
      }
      const timer = setTimeout(() => {
        signal.removeEventListener('abort', onClose)
        resolve()
      }, ms)
      signal.addEventListener('abort', onClose, { once: true })
    })
  }
}
