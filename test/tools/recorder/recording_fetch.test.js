import { jest } from '@jest/globals'
import { RecordingFetch } from '../../../tools/recorder/recording_fetch.js'

const GRAPHQL_URL = 'https://app.remarkable.com/api/graphql'
const STREAM_URL = 'https://web.eu.tectonic.remarkable.com/doc/v2/events/EVENTS-ID'

// An answer as the browser's fetch resolves with it, with where it ended.
function aResponse (body, { status = 200, url = GRAPHQL_URL, contentType = 'application/json' } = {}) {
  const response = new Response(body, { status, headers: { 'content-type': contentType } })
  Object.defineProperty(response, 'url', { value: url })
  return response
}

// A stream the test writes to, and its answer.
function aStream () {
  const encoder = new TextEncoder()
  let controller
  const body = new ReadableStream({ start: (streamController) => { controller = streamController } })
  return {
    response: aResponse(body, { url: STREAM_URL, contentType: 'text/event-stream' }),
    write: (text) => controller.enqueue(encoder.encode(text)),
    end: () => controller.close(),
    breakOff: () => controller.error(new TypeError('network error'))
  }
}

const readAll = async (response) => {
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  const read = async (text = '') => {
    const { done, value } = await reader.read()
    return done ? text : read(text + value)
  }
  return read()
}

describe('RecordingFetch', () => {
  describe('#fetch', () => {
    test('forwards the request, and resolves with the answer as it came', async () => {
      const fetch = jest.fn(async () => aResponse('[{"data":{}}]'))
      const recording = new RecordingFetch(fetch)

      const response = await recording.fetch(GRAPHQL_URL, { method: 'POST', body: '[]' })

      expect(fetch).toHaveBeenCalledWith(GRAPHQL_URL, { method: 'POST', body: '[]' })
      expect(response.url).toBe(GRAPHQL_URL)
      expect(await response.json()).toEqual([{ data: {} }])
    })

    test('calls fetch unbound, as the browser\'s fetch refuses any other `this`', async () => {
      const recording = new RecordingFetch(function (url) {
        if (this !== undefined) throw new TypeError('Illegal invocation')
        return aResponse('{}', { url })
      })

      await expect(recording.fetch(GRAPHQL_URL)).resolves.toBeInstanceOf(Response)
    })

    test('rejects as fetch rejects', async () => {
      const recording = new RecordingFetch(async () => { throw new TypeError('network error') })

      await expect(recording.fetch(GRAPHQL_URL)).rejects.toThrow(TypeError)
    })
  })

  describe('#exchanges', () => {
    test('writes down each request and its answer, in the order sent', async () => {
      const recording = new RecordingFetch(async (url) => aResponse(url === GRAPHQL_URL ? '[{"data":{"user":null}}]' : '{"sseUrl":"x"}', { url }))

      await recording.fetch(GRAPHQL_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '[{"operationName":"User"}]' })
      await recording.fetch('https://app.remarkable.com/api/events/url')

      expect(recording.exchanges).toEqual([
        {
          request: { method: 'POST', url: GRAPHQL_URL, headers: { 'content-type': 'application/json' }, json: [{ operationName: 'User' }] },
          response: { status: 200, url: GRAPHQL_URL, headers: { 'content-type': 'application/json' }, json: [{ data: { user: null } }] }
        },
        {
          request: { method: 'GET', url: 'https://app.remarkable.com/api/events/url', headers: {} },
          response: { status: 200, url: 'https://app.remarkable.com/api/events/url', headers: { 'content-type': 'application/json' }, json: { sseUrl: 'x' } }
        }
      ])
    })

    test('writes down a file by its size, and a body that is not JSON as text', async () => {
      const recording = new RecordingFetch(async () => aResponse('<html></html>', { contentType: 'text/html' }))

      await recording.fetch('https://storage.googleapis.com/x', { method: 'PUT', body: new Blob(['%PDF-1.4']) })

      const [{ request, response }] = recording.exchanges
      expect(request.binary).toEqual({ bytes: 8 })
      expect(response.text).toBe('<html></html>')
    })

    test('leaves out a request that got no answer', async () => {
      const recording = new RecordingFetch(async () => { throw new TypeError('network error') })
      await recording.fetch(GRAPHQL_URL).catch(() => undefined)

      expect(recording.exchanges).toEqual([])
    })

    describe('with an event stream', () => {
      beforeEach(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] }))
      afterEach(() => jest.useRealTimers())

      test('writes down each piece as it arrives, with the time since the one before', async () => {
        const stream = aStream()
        const recording = new RecordingFetch(async () => stream.response)
        const response = await recording.fetch(STREAM_URL)
        const text = readAll(response)

        jest.advanceTimersByTime(1200)
        stream.write('event: libUpdate\ndata: 1\n\n')
        await jest.advanceTimersByTimeAsync(300)
        stream.write('event: libUpdate\ndata: 2\n\n')
        await jest.advanceTimersByTimeAsync(0)
        stream.end()

        expect(await text).toBe('event: libUpdate\ndata: 1\n\nevent: libUpdate\ndata: 2\n\n')
        expect(recording.exchanges[0].response.stream).toEqual({
          chunks: [{ afterMs: 1200, text: 'event: libUpdate\ndata: 1\n\n' }, { afterMs: 300, text: 'event: libUpdate\ndata: 2\n\n' }],
          end: 'ended'
        })
      })

      test('writes down a stream the library closed as still open', async () => {
        const stream = aStream()
        const recording = new RecordingFetch(async () => stream.response)
        const reader = (await recording.fetch(STREAM_URL)).body.getReader()

        await reader.cancel()

        expect(recording.exchanges[0].response.stream.end).toBe('open')
      })

      test('writes down a stream aborted by the library as still open', async () => {
        const controller = new AbortController()
        const stream = aStream()
        const recording = new RecordingFetch(async () => stream.response)
        const reading = readAll(await recording.fetch(STREAM_URL, { signal: controller.signal }))

        controller.abort()
        stream.breakOff()

        await expect(reading).rejects.toThrow()
        expect(recording.exchanges[0].response.stream.end).toBe('open')
      })

      test('writes down a stream that broke off', async () => {
        const stream = aStream()
        const recording = new RecordingFetch(async () => stream.response)
        const reading = readAll(await recording.fetch(STREAM_URL))

        stream.breakOff()

        await expect(reading).rejects.toThrow(TypeError)
        expect(recording.exchanges[0].response.stream.end).toBe('broken')
      })
    })
  })

  describe('#failedRequests', () => {
    test('counts the requests that got no answer', async () => {
      const recording = new RecordingFetch(async () => { throw new TypeError('network error') })
      await recording.fetch(GRAPHQL_URL).catch(() => undefined)

      expect(recording.failedRequests).toBe(1)
    })
  })
})
