import { existsSync, readdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { isDeepStrictEqual } from 'node:util'

/** @typedef {import('./sanitise_recording.js').Recording} Recording */
/** @typedef {import('./sanitise_recording.js').RecordedRequest} RecordedRequest */
/** @typedef {import('./sanitise_recording.js').RecordedResponse} RecordedResponse */

/** Where the recordings are, one `<scenario>.json` each. */
const RECORDINGS = new URL('../../fixtures/remarkable_cloud/recordings/', import.meta.url)

const recordingUrl = (name) => new URL(`${name}.json`, RECORDINGS)

/**
 * Raised when the library sends a request the recording does not have, or
 * does not send one it has: YoLeo's requests changed since the recording,
 * or the scenario did.
 */
export class ReplayMismatchError extends Error {
  /** @param {string} message what was expected and what came */
  constructor (message) {
    super(message)
    this.name = 'ReplayMismatchError'
  }
}

/**
 * The reMarkable cloud as one recording saw it, answering `fetch` with the
 * recorded answers, with no network (MA-3).
 *
 * A request matches the first recorded request not answered yet with the
 * same method, address and body (JSON bodies compared as values, a file by
 * its size). Identical requests get their answers in the recorded order;
 * requests sent side by side (the events listener and a scenario) may come
 * in another order. A request that matches none is refused with a
 * `ReplayMismatchError` that shows it and the next recorded one: this is how
 * a change in YoLeo's queries shows up.
 *
 * An event stream is replayed piece by piece, each after its recorded wait,
 * on whatever timers the test runs (Jest's fake ones in the specs). It ends
 * or breaks off as it did; a stream the library closed stays open until the
 * library closes it again.
 *
 * @example
 * const cloud = await replayedCloud('rename')
 * const account = await WebApi.connect({ logger, fetch: cloud.fetch })
 * cloud.workspaceId                  // the run's folder, from the recording
 * cloud.expectEverythingReplayed()   // every recorded request was asked for
 */
export class ReplayedCloud {
  /** @type {Recording} */
  #recording
  /** @type {Set<number>} the indexes of the exchanges answered */
  #answered = new Set()
  /** @type {ReplayMismatchError[]} the requests refused, even when the library swallowed the error */
  #mismatches = []

  /** @param {Recording} recording a sanitised recording */
  constructor (recording) {
    this.#recording = recording
  }

  /** @type {string} the id of the folder the recorder created for the run inside `/YoLeo-test` */
  get workspaceId () {
    return this.#recording.workspaceId
  }

  /** @type {typeof fetch} answers the recorded requests, and refuses any other */
  get fetch () {
    return (url, init) => this.#answer(url, init)
  }

  /**
   * Fails unless the library asked for every recorded request, and sent none
   * the recording does not have.
   *
   * @throws {ReplayMismatchError} the first request refused, or the recorded requests never sent
   */
  expectEverythingReplayed () {
    if (this.#mismatches.length > 0) throw this.#mismatches[0]

    const unsent = this.#unanswered().map(({ request }) => describeRequest(request))
    if (unsent.length > 0) throw new ReplayMismatchError(`${unsent.length} recorded request(s) never sent:\n  ${unsent.join('\n  ')}`)
  }

  async #answer (url, { method = 'GET', body, signal } = {}) {
    if (signal?.aborted) throw signal.reason

    const sent = { method, url, body }
    const index = this.#recording.exchanges.findIndex((exchange, i) => !this.#answered.has(i) && matches(exchange.request, sent))
    if (index === -1) throw this.#mismatch(sent)

    this.#answered.add(index)
    return responseFrom(this.#recording.exchanges[index].response, signal)
  }

  #mismatch (sent) {
    const [next] = this.#unanswered()
    const expected = next ? describeRequest(next.request) : 'nothing more'
    const error = new ReplayMismatchError(`no recorded request matches\n  came:     ${describeSent(sent)}\n  expected: ${expected}`)
    this.#mismatches.push(error)
    return error
  }

  #unanswered () {
    return this.#recording.exchanges.filter((_, index) => !this.#answered.has(index))
  }
}

/**
 * The recording of a scenario, from `test/fixtures/remarkable_cloud/recordings/`.
 *
 * @param {string} name the scenario's name (`'upload-pdf'`)
 * @returns {Promise<Recording>}
 */
export async function readRecording (name) {
  return JSON.parse(await readFile(recordingUrl(name), 'utf8'))
}

/**
 * Whether the scenario has been recorded.
 *
 * @param {string} name the scenario's name
 * @returns {boolean}
 */
export const isRecorded = (name) => existsSync(recordingUrl(name))

/**
 * The scenario names of every recording there is.
 *
 * @returns {string[]}
 */
export const recordingNames = () => (existsSync(RECORDINGS)
  ? readdirSync(RECORDINGS).filter((file) => file.endsWith('.json')).map((file) => file.replace(/\.json$/, ''))
  : [])

/**
 * The cloud as the scenario's recording saw it.
 *
 * @param {string} name the scenario's name (`'upload-pdf'`)
 * @returns {Promise<ReplayedCloud>}
 */
export async function replayedCloud (name) {
  return new ReplayedCloud(await readRecording(name))
}

/**
 * @param {RecordedRequest} recorded
 * @param {{ method: string, url: string, body: string | Blob | undefined }} sent
 */
function matches (recorded, sent) {
  if (recorded.method !== sent.method || recorded.url !== sent.url) return false
  if (recorded.json !== undefined) return typeof sent.body === 'string' && isDeepStrictEqual(parsedOrText(sent.body), recorded.json)
  if (recorded.binary !== undefined) return sent.body?.size === recorded.binary.bytes
  return sent.body === undefined
}

function parsedOrText (text) {
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

/**
 * The answer as `fetch` resolves with it, with where it ended (`url`).
 *
 * @param {RecordedResponse} recorded
 * @param {AbortSignal} [signal]
 * @returns {Response}
 */
function responseFrom ({ status, url, headers, json, stream }, signal) {
  const body = stream ? replayedStream(stream, signal) : json === undefined ? null : JSON.stringify(json)
  const response = new Response(body, { status, headers })
  Object.defineProperty(response, 'url', { value: url })
  return response
}

/**
 * The stream's pieces, each after its wait once the library reads on; then
 * it ends, breaks off, or stays open, as recorded. Aborting the request
 * breaks it off, as it does a real one.
 */
function replayedStream ({ chunks, end }, signal) {
  const encoder = new TextEncoder()
  let next = 0
  let timer

  return new ReadableStream({
    start (controller) {
      signal?.addEventListener('abort', () => {
        clearTimeout(timer)
        controller.error(signal.reason)
      }, { once: true })
    },
    pull (controller) {
      if (next === chunks.length) return finish(controller, end)

      const { afterMs, text } = chunks[next]
      next += 1
      return new Promise((resolve) => {
        timer = setTimeout(() => {
          controller.enqueue(encoder.encode(text))
          resolve()
        }, afterMs)
      })
    },
    cancel () {
      clearTimeout(timer)
    }
  }, { highWaterMark: 0 })
}

// After the last piece: ended or broken off as recorded; otherwise open until the library closes it.
function finish (controller, end) {
  if (end === 'ended') controller.close()
  if (end === 'broken') controller.error(new TypeError('network error'))
  if (end === 'open') return new Promise(() => {})
}

function describeRequest ({ method, url, json, binary }) {
  return [method, url, json !== undefined && JSON.stringify(json), binary && `(a file of ${binary.bytes} bytes)`].filter(Boolean).join(' ')
}

function describeSent ({ method, url, body }) {
  const shown = typeof body === 'string' ? JSON.stringify(parsedOrText(body)) : body && `(a file of ${body.size} bytes)`
  return [method, url, shown].filter(Boolean).join(' ')
}
