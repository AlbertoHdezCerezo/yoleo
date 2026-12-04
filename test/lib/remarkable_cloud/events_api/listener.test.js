import { jest } from '@jest/globals'
import { EventsApi } from '../../../../src/lib/remarkable_cloud/events_api/events_api.js'
import { EventsListener } from '../../../../src/lib/remarkable_cloud/events_api/listener.js'
import { WebApi } from '../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import {
  EVENTS_ADDRESS_URL,
  LOGIN_URL,
  RECORDED_EVENTS,
  RECORDED_GENERATION,
  STREAM_ADDRESS_PREFIX,
  answer,
  answeringWith,
  jsonAnswer,
  memoryLogger,
  webCloudStub
} from '../../../support/remarkable_cloud/web_cloud_stub.js'

const CHANGED_ID = '853d8ae4-c016-434f-a63a-eefc25ab40bd'

// A change, as the stream announces it: the bare number, then the details.
const changeEvents = (json) => `event: libUpdate\ndata: ${json.latestGeneration}\n\nevent: libUpdateV2\ndata: ${JSON.stringify(json)}\n\n`

const addressRequests = (requests) => requests.filter(({ url }) => url === EVENTS_ADDRESS_URL)
const streamRequests = (requests) => requests.filter(({ url }) => url.startsWith(STREAM_ADDRESS_PREFIX))
const logged = (store, level) => store.list().filter((log) => log.level === level).map(({ content }) => content)

// Lets the streams, promises and zero-delay timers under way run (setImmediate is left real).
async function settle () {
  jest.advanceTimersByTime(0)
  await new Promise((resolve) => setImmediate(resolve))
}

// Settles until `condition` holds, or fails.
async function until (condition, tries = 100) {
  if (condition()) return
  if (tries === 0) throw new Error('the condition never held')
  await settle()
  return until(condition, tries - 1)
}

// Moves the clock on by `ms`, then lets what it set off run.
async function advance (ms) {
  jest.advanceTimersByTime(ms)
  await settle()
}

// Settles until the listener has logged `content` at `level`.
const untilLogged = (store, level, content) => until(() => logged(store, level).includes(content))

const STREAM_ENDED = 'events: stream ended after 0 s; reconnecting in 1 s'

// A started listener on `cloud`, with what it reported.
function aListener (cloud = webCloudStub()) {
  const { logger, store } = memoryLogger()
  const changes = []
  const errors = []
  const listener = new EventsListener({ logger, fetch: cloud.fetch, onChange: (change) => changes.push(change), onError: (error) => errors.push(error) })
  listener.start()
  return { cloud, listener, changes, errors, store }
}

// A listener that has connected once and read its first generation.
async function aListeningListener (cloud) {
  const listening = aListener(cloud)
  await until(() => logged(listening.store, 'info').some((content) => content.startsWith('events: listening from')))
  return listening
}

// A cloud whose events address answers `status` while `failing.now` is true.
function aFailingCloud (status, cloud = webCloudStub()) {
  const failing = { now: false }
  const fetch = async (url, init = {}) => {
    if (url !== EVENTS_ADDRESS_URL || !failing.now) return cloud.fetch(url, init)

    cloud.requests.push({ url, ...init })
    return answer({ status, url })
  }
  return { cloud: { ...cloud, fetch }, failing }
}

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] })
})

afterEach(() => {
  jest.useRealTimers()
})

describe('EventsListener', () => {
  describe('#start', () => {
    test('reads the library\'s generation, then reports each change the stream announces, with its generation and ids', async () => {
      const { cloud, changes, store } = await aListeningListener()
      const stream = await cloud.openedStream(0)

      stream.write(RECORDED_EVENTS)
      await until(() => changes.length === 4)

      expect(logged(store, 'info')).toContain(`events: listening from generation ${RECORDED_GENERATION}`)
      expect(changes.map((change) => change.toJSON())).toEqual([
        { generation: 1796296310992930, changedIds: [CHANGED_ID], deletedIds: [], complete: true },
        { generation: 1796297747801378, changedIds: ['3de9691b-d1cf-429e-9aa2-7b0d7108c84f'], deletedIds: [], complete: true },
        { generation: 1796297770092158, changedIds: ['bff16977-eb6a-44a2-adc3-9593b4796421'], deletedIds: [], complete: true },
        {
          generation: 1796297777239149,
          changedIds: [],
          deletedIds: ['a9de3c28-5701-4705-9f7c-5df2be864302', 'bff16977-eb6a-44a2-adc3-9593b4796421', 'ea3c1fb7-c3d2-4399-a4d3-96e5085a9e43'],
          complete: true
        }
      ])
    })

    test('ignores libUpdate and the timeout keep-alive', async () => {
      const { cloud, changes, store } = await aListeningListener()

      ;(await cloud.openedStream(0)).write('event: timeout\ndata: \n\nevent: libUpdate\ndata: 1796296310992930\n\n')
      await settle()

      expect(changes).toEqual([])
      expect(logged(store, 'warn')).toEqual([])
    })

    test('logs an event it does not know, and carries on', async () => {
      const { cloud, changes, store } = await aListeningListener()
      const stream = await cloud.openedStream(0)

      stream.write('event: libUpdateV3\ndata: {}\n\n')
      stream.write(changeEvents({ latestGeneration: RECORDED_GENERATION + 1, entriesChanged: [CHANGED_ID] }))
      await until(() => changes.length === 1)

      expect(logged(store, 'warn')).toEqual(['events: unknown event "libUpdateV3" ignored'])
    })

    test('asks for the address with the web login, and reads the stream without it', async () => {
      const { cloud } = await aListeningListener()

      expect(addressRequests(cloud.requests).map(({ credentials }) => credentials)).toEqual(['include'])
      expect(streamRequests(cloud.requests).map(({ credentials }) => credentials)).toEqual(['omit'])
    })

    test.each([
      ['ends', (stream) => stream.end()],
      ['breaks off', (stream) => stream.breakOff()]
    ])('connects again after 1 s with a new address when the stream %s', async (_, endTheStream) => {
      const { cloud, errors, store } = await aListeningListener()

      endTheStream(await cloud.openedStream(0))
      await untilLogged(store, 'warn', STREAM_ENDED)
      await advance(999)
      expect(addressRequests(cloud.requests)).toHaveLength(1)

      await advance(1)
      await cloud.openedStream(1)

      const [first, second] = streamRequests(cloud.requests).map(({ url }) => url)
      expect(second).not.toBe(first)
      expect(errors).toEqual([])
    })

    test('waits 1 s, 2 s, 4 s… up to 60 s between failed attempts, and 1 s again after connecting', async () => {
      const { cloud, failing } = aFailingCloud(503)
      const { store, errors } = await aListeningListener(cloud)
      failing.now = true
      ;(await cloud.openedStream(0)).end()
      await untilLogged(store, 'warn', STREAM_ENDED)

      const waits = [1, 2, 4, 8, 16, 32, 60, 60]
      await waits.reduce(async (previous, wait, attempt) => {
        await previous
        await advance(attempt === 0 ? 1000 : waits[attempt - 1] * 1000)
        await until(() => logged(store, 'warn').some((content) => content.endsWith(`trying again in ${wait} s`)) &&
          addressRequests(cloud.requests).length === attempt + 2)
      }, Promise.resolve())

      await advance(59_999)
      expect(addressRequests(cloud.requests)).toHaveLength(waits.length + 1)

      failing.now = false
      await advance(1)
      ;(await cloud.openedStream(1)).end()
      await until(() => logged(store, 'warn').filter((content) => content.endsWith('reconnecting in 1 s')).length === 2)

      expect(errors).toEqual([])
    })

    test.each([403, 503])('tries a stream that answers %i again with a new address', async (status) => {
      const cloud = webCloudStub()
      let refused = false
      const fetch = async (url, init = {}) => {
        if (!url.startsWith(STREAM_ADDRESS_PREFIX) || refused) return cloud.fetch(url, init)

        refused = true
        cloud.requests.push({ url, ...init })
        return jsonAnswer({ message: 'Forbidden' }, { status, url })
      }
      const { errors, store } = aListener({ ...cloud, fetch })

      await until(() => logged(store, 'warn').some((content) => content.endsWith('trying again in 1 s')))
      await advance(1000)
      await cloud.openedStream(0)

      expect(addressRequests(cloud.requests)).toHaveLength(2)
      expect(errors).toEqual([])
    })

    test('reports a change that is not complete when the generation grew while it was not listening', async () => {
      const { cloud, changes, store } = await aListeningListener()

      ;(await cloud.openedStream(0)).end()
      cloud.generation = RECORDED_GENERATION + 10
      await untilLogged(store, 'warn', STREAM_ENDED)
      await advance(1000)
      await until(() => changes.length === 1)

      expect(changes[0].toJSON()).toEqual({ generation: RECORDED_GENERATION + 10, changedIds: [], deletedIds: [], complete: false })
      expect(logged(store, 'info')).toContain('events: reconnected; generation grew while not listening (complete: false)')
    })

    test('reports nothing when the generation did not grow while it was not listening', async () => {
      const { cloud, changes, store } = await aListeningListener()

      ;(await cloud.openedStream(0)).end()
      await untilLogged(store, 'warn', STREAM_ENDED)
      await advance(1000)
      await untilLogged(store, 'info', 'events: reconnected; nothing changed while not listening')

      expect(changes).toEqual([])
    })

    test('compares with the generation of the last change the stream announced', async () => {
      const { cloud, changes, store } = await aListeningListener()
      const stream = await cloud.openedStream(0)

      cloud.generation = RECORDED_GENERATION + 10
      stream.write(changeEvents({ latestGeneration: cloud.generation, entriesChanged: [CHANGED_ID] }))
      await until(() => changes.length === 1)
      stream.end()
      await untilLogged(store, 'warn', STREAM_ENDED)
      await advance(1000)
      await untilLogged(store, 'info', 'events: reconnected; nothing changed while not listening')

      expect(changes).toHaveLength(1)
    })

    test('renews the web session once when the address answers 401, and listens', async () => {
      const { cloud, errors } = await aListeningListener(webCloudStub({ signedIn: false }))

      expect(cloud.requests.filter(({ url }) => url === LOGIN_URL)).toHaveLength(1)
      expect(addressRequests(cloud.requests)).toHaveLength(2)
      expect(errors).toEqual([])
    })

    test('stops with an AccessLostError, and sends nothing more, when still signed out after renewing', async () => {
      const { cloud, errors } = aListener(webCloudStub({ signedIn: false, login: 'renews-without-signing-in' }))

      await until(() => errors.length === 1)
      const sent = cloud.requests.length
      await advance(120_000)

      expect(errors[0]).toBeInstanceOf(EventsApi.AccessLostError)
      expect(errors[0].reason).toBe('signed-out')
      expect(cloud.requests).toHaveLength(sent)
      expect(cloud.streams).toEqual([])
    })

    test('turns the WebApi error of the web session into the EventsApi error of its kind, with its cause', async () => {
      const { errors } = aListener(webCloudStub({ signedIn: false, login: 'signed-out' }))

      await until(() => errors.length === 1)

      expect(errors[0]).toBeInstanceOf(EventsApi.AccessLostError)
      expect(errors[0].cause).toBeInstanceOf(WebApi.AccessLostError)
    })

    test('turns a WebApi.ProtocolError from the generation\'s query into an EventsApi.ProtocolError, with its cause', async () => {
      const cloud = answeringWith(webCloudStub(), 'LibraryGeneration', { data: { files: { generation: 'not a number', __typename: 'PaginatedFiles' } } })
      const { errors } = aListener(cloud)

      await until(() => errors.length === 1)

      expect(errors[0]).toBeInstanceOf(EventsApi.ProtocolError)
      expect(errors[0].cause).toBeInstanceOf(WebApi.ProtocolError)
    })

    test('stops with a ProtocolError on a libUpdateV2 it cannot read, and does not connect again', async () => {
      const { cloud, errors, store } = await aListeningListener()
      const stream = await cloud.openedStream(0)

      stream.write('event: libUpdateV2\ndata: {"latestGeneration":"soon"}\n\n')
      await until(() => errors.length === 1)
      await advance(120_000)

      expect(errors[0]).toBeInstanceOf(EventsApi.ProtocolError)
      expect(stream.open).toBe(false)
      expect(addressRequests(cloud.requests)).toHaveLength(1)
      expect(logged(store, 'error').at(-1)).toMatch(/^events: libUpdateV2: unreadable event .*; stopped$/)
    })

    test('stops with a ProtocolError on an address on another host, before connecting to it', async () => {
      const cloud = webCloudStub()
      const fetch = async (url, init = {}) => {
        if (url !== EVENTS_ADDRESS_URL) return cloud.fetch(url, init)

        cloud.requests.push({ url, ...init })
        return jsonAnswer({ sseUrl: 'https://web.us.tectonic.remarkable.com/doc/v2/events/events-id-fixture' }, { url })
      }
      const { errors, store } = aListener({ ...cloud, fetch })

      await until(() => errors.length === 1)

      expect(errors[0]).toBeInstanceOf(EventsApi.ProtocolError)
      expect(cloud.requests.map(({ url }) => new URL(url).host)).not.toContain('web.us.tectonic.remarkable.com')
      expect(logged(store, 'error')).toEqual(['events: events are served from a host YoLeo may not reach (web.us.tectonic.remarkable.com); stopped'])
    })

    test.each([
      ['not an address', 'events-id-fixture'],
      ['an HTTP address', 'http://web.eu.tectonic.remarkable.com/doc/v2/events/events-id-fixture']
    ])('stops with a ProtocolError when the address is %s', async (_, sseUrl) => {
      const cloud = webCloudStub()
      const fetch = async (url, init = {}) => url === EVENTS_ADDRESS_URL ? jsonAnswer({ sseUrl }, { url }) : cloud.fetch(url, init)
      const { errors } = aListener({ ...cloud, fetch })

      await until(() => errors.length === 1)

      expect(errors[0]).toBeInstanceOf(EventsApi.ProtocolError)
      expect(cloud.streams).toEqual([])
    })
  })

  describe('#close', () => {
    test('aborts the stream; nothing is sent and nothing is called after it', async () => {
      const { cloud, listener, changes, errors } = await aListeningListener()
      const stream = await cloud.openedStream(0)
      const sent = cloud.requests.length

      await listener.close()
      cloud.generation += 10
      await advance(120_000)

      expect(stream.open).toBe(false)
      expect(cloud.requests).toHaveLength(sent)
      expect(changes).toEqual([])
      expect(errors).toEqual([])
    })

    test('aborts the wait before connecting again', async () => {
      const { cloud, listener, store } = await aListeningListener()
      ;(await cloud.openedStream(0)).end()
      await untilLogged(store, 'warn', STREAM_ENDED)
      const sent = cloud.requests.length

      await listener.close()
      await advance(120_000)

      expect(cloud.requests).toHaveLength(sent)
      expect(logged(store, 'info').at(-1)).toBe('events: stopped listening')
    })

    test('stops a connection under way before its stream is read', async () => {
      const { cloud, listener, changes } = aListener()

      await cloud.openedStream(0)
      await listener.close()
      await advance(120_000)

      expect(cloud.streams.map(({ open }) => open)).toEqual([false])
      expect(cloud.streams).toHaveLength(1)
      expect(changes).toEqual([])
    })
  })
})
