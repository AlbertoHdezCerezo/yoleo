import { LOG_CONTEXT } from '../log_context.js'
import { GraphqlClient } from '../web_api/graphql/client.js'
import { OperationsRegistry } from '../web_api/graphql/operations_registry.js'
import { HttpClient } from '../web_api/http/client.js'
import { Session } from '../web_api/session.js'
import { eventsApiErrorFrom } from './errors.js'
import { EventStream } from './event_stream.js'
import { LibraryChange } from './library_change.js'

/** @typedef {import('../../logging/logger.js').Logger} Logger */

/** The generation comes with any page of the files list; the web app asks for one item. */
const GENERATION_INPUT = { limit: 1 }

/** The wait before subscribing again after a stream that lasted ends. */
const RECONNECT_WAIT_MS = 1000
/** The first and the longest wait between failed attempts; it doubles in between. */
const FIRST_RETRY_WAIT_MS = 1000
const LONGEST_RETRY_WAIT_MS = 60_000
/** A stream that ends sooner than this counts as a failed attempt, so the waits grow. */
const SHORTEST_STREAM_MS = 10_000

const seconds = (ms) => Math.round(ms / 1000)

/**
 * Listens to the library's events and reports each change, subscribing again
 * on its own until it is closed. Built and started by `EventsApi.listen`; see
 * its doc comment for what a change means.
 *
 * Each subscription opens a new `EventStream`, then reads the library's
 * generation: the first time, it is where listening starts; after a
 * reconnection, a generation that grew while YoLeo was not listening is
 * reported as a change that is not complete. Then it listens to the stream's
 * events until the stream ends. A stream that ends is subscribed to again
 * after 1 s; a failed attempt, or a stream that ends within 10 s, after 1 s,
 * 2 s, 4 s… up to 60 s, so a stream that keeps ending at once is not opened
 * again every second.
 * Only what retrying cannot fix (signed out for good, an answer YoLeo does not
 * understand) stops it and reaches `onError`.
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
  /** @type {number | null} the library's generation seen last; null before the first subscription (private: #39) */
  #generation = null
  /** @type {number} attempts that failed (or streams that ended within 10 s) since the last stream that lasted */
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
    while (!this.#closed) {
      await this.#subscribeAndListenToEvents()
      await this.#wait(this.#nextWaitMs())
    }
  }

  async #subscribeAndListenToEvents () {
    let stream
    try {
      stream = await this.#subscribe()
    } catch (error) {
      if (!this.#canRetryListeningToEvents(error)) throw error
      this.#failedAttempts += 1
      this.#logger.warn(`events: could not connect (${eventsApiErrorFrom(error).message}); trying again in ${seconds(this.#nextWaitMs())} s`, LOG_CONTEXT)
      return
    }

    const openedAt = Date.now()
    try {
      await this.#listenToEvents(stream)
    } catch (error) {
      if (!this.#canRetryListeningToEvents(error)) throw error
    } finally {
      await stream.close()
    }

    // A stream that ends soon after opening counts as a failed attempt, so the waits grow.
    this.#failedAttempts = this.#streamLastedLongEnough(openedAt) ? 0 : this.#failedAttempts + 1
    if (!this.#closed) {
      this.#logger.warn(`events: stream ended after ${seconds(Date.now() - openedAt)} s; reconnecting in ${seconds(this.#nextWaitMs())} s`, LOG_CONTEXT)
    }
  }

  // Opens a new stream, then catches up on what changed while not listening.
  async #subscribe () {
    const seenBefore = this.#generation
    const stream = await EventStream.open({ httpClient: this.#httpClient, session: this.#session, fetch: this.#fetch })

    try {
      await this.#catchUp(seenBefore)
    } catch (error) {
      await stream.close()
      throw error
    }
    return stream
  }

  async #listenToEvents (stream) {
    while (stream.isOpen) {
      const event = await stream.listenToNextEvent()
      if (event) this.#handle(event)
    }
  }

  // Retried: a network failure, or anything once closed. Not retried: signed out for good, or an answer YoLeo does not understand.
  #canRetryListeningToEvents (error) {
    return this.#closed || eventsApiErrorFrom(error).retryable
  }

  #streamLastedLongEnough (openedAt) {
    return Date.now() - openedAt >= SHORTEST_STREAM_MS
  }

  // After a stream that lasted, a short pause; after failed attempts, a longer one each time.
  #nextWaitMs () {
    if (this.#failedAttempts === 0) return RECONNECT_WAIT_MS
    return Math.min(FIRST_RETRY_WAIT_MS * 2 ** (this.#failedAttempts - 1), LONGEST_RETRY_WAIT_MS)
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

  #handle (event) {
    if (event.isIgnored) return
    if (!event.isLibraryUpdate) {
      this.#logger.warn(`events: unknown event ${JSON.stringify(event.type)} ignored`, LOG_CONTEXT)
      return
    }

    const change = event.toLibraryChange()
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
