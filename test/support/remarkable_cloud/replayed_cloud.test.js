import { jest } from '@jest/globals'
import { WebApi } from '../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { ReplayMismatchError, ReplayedCloud, isRecorded, recordingNames, replayedCloud } from './replayed_cloud.js'
import { FAKE } from './sanitise_recording.js'
import { memoryLogger } from './web_cloud_stub.js'

// Hand-made recordings: the specs never depend on a real one.
const WORKSPACE = '11111111-1111-4111-8111-111111111111'
const GRAPHQL_URL = 'https://app.remarkable.com/api/graphql'
const STORAGE_URL = 'https://storage.googleapis.com/rm-client-file-imports-x/uploads%2Fx?X-Goog-Signature=REDACTED'
const STREAM_URL = 'https://web.eu.tectonic.remarkable.com/doc/v2/events/EVENTS-ID'

const USER_QUERY = { operationName: 'User', variables: {}, query: 'query User { user { __typename sub email } }' }

const graphqlExchange = (operations, answers) => ({
  request: { method: 'POST', url: GRAPHQL_URL, headers: { 'content-type': 'application/json' }, json: operations },
  response: { status: 200, url: GRAPHQL_URL, headers: { 'content-type': 'application/json' }, json: answers }
})

const userExchange = graphqlExchange([USER_QUERY], [{ data: { user: { sub: FAKE.accountId, email: FAKE.email, __typename: 'User' } } }])
const documentExchange = (id, document) => graphqlExchange(
  [{ operationName: 'Document', variables: { id }, query: 'query Document($id: String!) { … }' }],
  [{ data: { document } }]
)
const putExchange = {
  request: { method: 'PUT', url: STORAGE_URL, headers: { 'content-type': 'application/pdf' }, binary: { bytes: 4 } },
  response: { status: 200, url: STORAGE_URL, headers: {} }
}
const streamExchange = (end) => ({
  request: { method: 'GET', url: STREAM_URL, headers: {} },
  response: {
    status: 200,
    url: STREAM_URL,
    headers: { 'content-type': 'text/event-stream' },
    stream: { chunks: [{ afterMs: 1000, text: 'event: libUpdate\ndata: 1\n\n' }, { afterMs: 500, text: 'event: libUpdate\ndata: 2\n\n' }], end }
  }
})

const aCloud = (...exchanges) => new ReplayedCloud({ scenario: 'made-up', recordedAt: '2026-12-05', workspaceId: WORKSPACE, exchanges })

const post = (cloud, body) => cloud.fetch(GRAPHQL_URL, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) })

// Whether the promise has settled once what is under way has run.
async function hasSettled (promise) {
  let settled = false
  promise.then(() => { settled = true }, () => { settled = true })
  await jest.advanceTimersByTimeAsync(0)
  return settled
}

describe('ReplayedCloud', () => {
  describe('#fetch', () => {
    test('answers a recorded request with its status, address and body', async () => {
      const response = await post(aCloud(userExchange), [USER_QUERY])

      expect(response.status).toBe(200)
      expect(response.url).toBe(GRAPHQL_URL)
      expect(await response.json()).toEqual(userExchange.response.json)
    })

    test('compares JSON bodies as values, whatever their spacing and key order', async () => {
      const { operationName, variables, query } = USER_QUERY
      const response = await post(aCloud(userExchange), JSON.stringify([{ query, variables, operationName }], null, 2))

      expect(response.status).toBe(200)
    })

    test('answers identical requests with their answers in the recorded order', async () => {
      const cloud = aCloud(documentExchange('d1', { id: 'd1' }), documentExchange('d1', null))
      const body = documentExchange('d1').request.json

      expect(await (await post(cloud, body)).json()).toEqual([{ data: { document: { id: 'd1' } } }])
      expect(await (await post(cloud, body)).json()).toEqual([{ data: { document: null } }])
    })

    test('answers a request recorded after another still to come, as requests sent side by side may swap', async () => {
      const cloud = aCloud(userExchange, documentExchange('d1', null))

      expect((await post(cloud, documentExchange('d1').request.json)).status).toBe(200)
      expect((await post(cloud, [USER_QUERY])).status).toBe(200)
    })

    test('refuses a request the recording does not have', async () => {
      await expect(aCloud(userExchange).fetch('https://app.remarkable.com/api/events/url')).rejects.toThrow(ReplayMismatchError)
    })

    test('refuses a request whose body changed', async () => {
      await expect(post(aCloud(userExchange), [{ ...USER_QUERY, query: 'query User { user { sub } }' }])).rejects.toThrow(ReplayMismatchError)
    })

    test('refuses a request answered already', async () => {
      const cloud = aCloud(userExchange)
      await post(cloud, [USER_QUERY])

      await expect(post(cloud, [USER_QUERY])).rejects.toThrow(ReplayMismatchError)
    })

    test('matches a file by its size', async () => {
      const cloud = aCloud(putExchange, putExchange)

      expect((await cloud.fetch(STORAGE_URL, { method: 'PUT', body: new Blob(['%PDF']) })).status).toBe(200)
      await expect(cloud.fetch(STORAGE_URL, { method: 'PUT', body: new Blob(['%PDF-1.4']) })).rejects.toThrow(ReplayMismatchError)
    })

    test('refuses a request whose signal is already aborted, as fetch does', async () => {
      const controller = new AbortController()
      controller.abort()

      await expect(aCloud(userExchange).fetch(GRAPHQL_URL, { method: 'POST', body: JSON.stringify([USER_QUERY]), signal: controller.signal })).rejects.toThrow()
    })

    test('answers the library as the cloud did', async () => {
      const { logger } = memoryLogger()
      const account = await WebApi.connect({ logger, fetch: aCloud(userExchange).fetch })

      expect(account.email).toBe(FAKE.email)
    })

    describe('with an event stream', () => {
      beforeEach(() => jest.useFakeTimers())
      afterEach(() => jest.useRealTimers())

      const openStream = async (cloud, init) => (await cloud.fetch(STREAM_URL, init)).body.pipeThrough(new TextDecoderStream()).getReader()

      test('sends each piece after its recorded wait', async () => {
        const reader = await openStream(aCloud(streamExchange('open')))
        const first = reader.read()

        await jest.advanceTimersByTimeAsync(999)
        expect(await hasSettled(first)).toBe(false)
        await jest.advanceTimersByTimeAsync(1)
        expect((await first).value).toContain('data: 1')

        const second = reader.read()
        await jest.advanceTimersByTimeAsync(500)
        expect((await second).value).toContain('data: 2')
      })

      // The next piece, letting its wait (1 s at most here) pass.
      async function nextPiece (reader) {
        const piece = reader.read()
        await jest.advanceTimersByTimeAsync(1000)
        return piece
      }

      test('stays open after the last piece when the library closed it', async () => {
        const reader = await openStream(aCloud(streamExchange('open')))
        await nextPiece(reader)
        await nextPiece(reader)

        expect(await hasSettled(nextPiece(reader))).toBe(false)
        await reader.cancel()
      })

      test('ends after the last piece when the server ended it', async () => {
        const reader = await openStream(aCloud(streamExchange('ended')))
        await nextPiece(reader)
        await nextPiece(reader)

        expect(await nextPiece(reader)).toEqual({ done: true, value: undefined })
      })

      test('breaks off after the last piece when it broke off', async () => {
        const reader = await openStream(aCloud(streamExchange('broken')))
        await nextPiece(reader)
        await nextPiece(reader)

        const brokenOff = expect(reader.read()).rejects.toThrow(TypeError)
        await jest.advanceTimersByTimeAsync(1000)
        await brokenOff
      })

      test('breaks off when the request is aborted', async () => {
        const controller = new AbortController()
        const reader = await openStream(aCloud(streamExchange('open')), { signal: controller.signal })
        const first = reader.read()

        controller.abort()

        await expect(first).rejects.toThrow()
      })
    })
  })

  describe('#workspaceId', () => {
    test('is the run\'s folder, from the recording', () => {
      expect(aCloud().workspaceId).toBe(WORKSPACE)
    })
  })

  describe('#expectEverythingReplayed', () => {
    test('passes once every recorded request was sent', async () => {
      const cloud = aCloud(userExchange)
      await post(cloud, [USER_QUERY])

      expect(() => cloud.expectEverythingReplayed()).not.toThrow()
    })

    test('fails when a recorded request was never sent', () => {
      expect(() => aCloud(userExchange).expectEverythingReplayed()).toThrow(ReplayMismatchError)
    })

    test('fails when a request was refused, even when the library swallowed the error', async () => {
      const cloud = aCloud()
      await cloud.fetch(GRAPHQL_URL).catch(() => undefined)

      expect(() => cloud.expectEverythingReplayed()).toThrow(ReplayMismatchError)
    })
  })
})

describe('isRecorded', () => {
  test('is false for a scenario with no recording', () => {
    expect(isRecorded('never-recorded')).toBe(false)
  })
})

describe('recordingNames', () => {
  test('names only scenarios that are recorded', () => {
    recordingNames().forEach((name) => expect(isRecorded(name)).toBe(true))
  })
})

describe('replayedCloud', () => {
  test('fails for a scenario with no recording', async () => {
    await expect(replayedCloud('never-recorded')).rejects.toThrow()
  })
})
