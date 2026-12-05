/** @typedef {import('../../test/support/remarkable_cloud/sanitise_recording.js').RecordedExchange} RecordedExchange */
/** @typedef {import('../../test/support/remarkable_cloud/sanitise_recording.js').RecordedRequest} RecordedRequest */
/** @typedef {import('../../test/support/remarkable_cloud/sanitise_recording.js').RecordedResponse} RecordedResponse */

const EVENT_STREAM = /^text\/event-stream/

/**
 * Wraps `fetch`: forwards each request and writes down the exchange, in the
 * order the requests were sent, as the replayer reads it. An event stream is
 * written down as its pieces arrive, with the time between them, and how it
 * finished. What it writes down still holds every secret: the recorder
 * sanitises it before anything leaves the page.
 *
 * The cookie is never seen: the browser attaches it, and the page cannot read
 * it (HttpOnly).
 *
 * @example
 * const recording = new RecordingFetch(fetch)
 * await WebApi.connect({ logger, fetch: recording.fetch })
 * recording.exchanges        // [{ request: { method: 'POST', … }, response: { status: 200, … } }]
 */
export class RecordingFetch {
  /** @type {typeof fetch} */
  #fetch
  /** @type {RecordedExchange[]} */
  #exchanges = []
  #failedRequests = 0

  /** @param {typeof fetch} fetch sends the requests */
  constructor (fetch) {
    this.#fetch = fetch
  }

  /** @type {typeof fetch} forwards each request, and writes it down with its answer */
  get fetch () {
    return (url, init) => this.#send(url, init)
  }

  /**
   * Every exchange answered so far, in the order the requests were sent. A
   * stream's pieces keep arriving until it finishes.
   *
   * @type {RecordedExchange[]}
   */
  get exchanges () {
    return this.#exchanges.filter(({ response }) => response !== null)
  }

  /**
   * How many requests got no answer (`fetch` rejected): they are not written
   * down, so a replay would not follow the run.
   *
   * @type {number}
   */
  get failedRequests () {
    return this.#failedRequests
  }

  async #send (url, init = {}) {
    const exchange = { request: requestFrom(url, init), response: null }
    this.#exchanges.push(exchange)

    // Called unbound: the browser's fetch refuses any `this` but the global one.
    const fetch = this.#fetch
    let response
    try {
      response = await fetch(url, init)
    } catch (error) {
      this.#failedRequests += 1
      throw error
    }

    const recorded = { status: response.status, url: response.url, headers: Object.fromEntries(response.headers) }
    exchange.response = recorded
    if (EVENT_STREAM.test(response.headers.get('content-type') ?? '')) return recordedStream(response, recorded, init.signal)

    Object.assign(recorded, bodyFromText(await response.clone().text()))
    return response
  }
}

/** @returns {RecordedRequest} */
function requestFrom (url, { method = 'GET', headers, body }) {
  const recorded = { method, url, headers: Object.fromEntries(new Headers(headers)) }
  if (body === undefined || body === null) return recorded
  if (typeof body === 'string') return { ...recorded, ...bodyFromText(body) }
  return { ...recorded, binary: { bytes: body.size } }
}

// JSON when it is; other text as it is, for the sanitiser to drop.
function bodyFromText (text) {
  if (text === '') return {}
  try {
    return { json: JSON.parse(text) }
  } catch {
    return { text }
  }
}

/**
 * The same answer, its body written down piece by piece as the library reads it.
 *
 * @param {Response} response
 * @param {RecordedResponse} recorded
 * @param {AbortSignal} [signal] aborted when the library stops listening
 * @returns {Response}
 */
function recordedStream (response, recorded, signal) {
  const stream = { chunks: [], end: 'open' }
  recorded.stream = stream
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let lastAt = Date.now()

  const body = new ReadableStream({
    async pull (controller) {
      let result
      try {
        result = await reader.read()
      } catch (error) {
        // Aborted by the library: still open as far as the server is concerned.
        stream.end = signal?.aborted ? 'open' : 'broken'
        controller.error(error)
        return
      }

      if (result.done) {
        stream.end = 'ended'
        controller.close()
        return
      }
      const now = Date.now()
      stream.chunks.push({ afterMs: now - lastAt, text: decoder.decode(result.value, { stream: true }) })
      lastAt = now
      controller.enqueue(result.value)
    },
    cancel (reason) {
      stream.end = 'open'
      return reader.cancel(reason)
    }
  }, { highWaterMark: 0 })

  const forwarded = new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers })
  Object.defineProperty(forwarded, 'url', { value: response.url })
  return forwarded
}
