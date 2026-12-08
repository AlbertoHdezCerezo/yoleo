import { readFileSync } from 'node:fs'
import { jest } from '@jest/globals'
import { BaseApi } from '../../../../src/lib/remarkable_cloud/base_api/base_api.js'
import { EventsApi } from '../../../../src/lib/remarkable_cloud/events_api/events_api.js'
import { EventsListener } from '../../../../src/lib/remarkable_cloud/events_api/listener.js'
import {
  EVENTS_ADDRESS_URL,
  RECORDED_EVENTS,
  STREAM_ADDRESS_PREFIX,
  memoryLogger,
  operationsSent,
  webCloudStub
} from '../../../support/remarkable_cloud/web_cloud_stub.js'

const MANIFEST = JSON.parse(readFileSync(new URL('../../../../src/manifest.json', import.meta.url), 'utf8'))

// The origins the manifest lets the extension reach, on every browser.
const GRANTED_ORIGINS = [...MANIFEST['chromium:host_permissions'], ...MANIFEST['firefox:permissions']]
  // Firefox's list also holds API permissions (`activeTab`): only the site patterns count
  .filter((permission) => permission.includes('://'))
  .map((pattern) => new URL(pattern.replace('*', '')).origin)

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/

// Settles until `condition` holds, or fails; zero-delay timers (the stub's login) run on the way.
async function until (condition, tries = 100) {
  if (condition()) return
  if (tries === 0) throw new Error('the condition never held')
  jest.advanceTimersByTime(0)
  await new Promise((resolve) => setImmediate(resolve))
  return until(condition, tries - 1)
}

// Listens to `cloud` through EventsApi.listen, keeping what it reports.
async function listen (cloud) {
  const { logger, store } = memoryLogger()
  const changes = []
  const listener = await EventsApi.listen({ logger, fetch: cloud.fetch, onChange: (change) => changes.push(change), onError: () => {} })
  return { listener, changes, store }
}

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] })
})

afterEach(() => {
  jest.useRealTimers()
})

describe('EventsApi', () => {
  describe('.name', () => {
    test('is EventsApi', () => {
      expect(EventsApi.name).toBe('EventsApi')
    })
  })

  describe.each([
    ['NetworkError', BaseApi.NetworkError],
    ['AccessLostError', BaseApi.AccessLostError],
    ['ProtocolError', BaseApi.ProtocolError]
  ])('.%s', (name, BaseKind) => {
    test('is EventsApi\'s own, extending BaseApi\'s kind', () => {
      expect(EventsApi[name].prototype).toBeInstanceOf(BaseKind)
      expect(EventsApi[name].prototype.name).toBe(`EventsApi.${name}`)
    })
  })

  describe('.listen', () => {
    test('returns a started listener, which reports the changes the stream announces', async () => {
      const cloud = webCloudStub()
      const { listener, changes } = await listen(cloud)

      ;(await cloud.openedStream(0)).write(RECORDED_EVENTS)
      await until(() => changes.length === 4)
      await listener.close()

      expect(listener).toBeInstanceOf(EventsListener)
    })

    test('only reaches hosts the manifest grants, over HTTPS: the address with the web login, the stream without it', async () => {
      const cloud = webCloudStub({ signedIn: false })
      const { listener } = await listen(cloud)

      await until(() => operationsSent(cloud.requests).includes('LibraryGeneration'))
      await listener.close()

      expect(cloud.requests.length).toBeGreaterThan(0)
      cloud.requests.forEach(({ url, credentials }) => {
        expect(new URL(url).protocol).toBe('https:')
        expect(GRANTED_ORIGINS).toContain(new URL(url).origin)
        expect(credentials).toBe(url.startsWith(STREAM_ADDRESS_PREFIX) ? 'omit' : 'include')
      })
      expect(cloud.requests.map(({ url }) => url)).toContain(EVENTS_ADDRESS_URL)
    })

    test('logs neither the stream address, an id, nor a name', async () => {
      const cloud = webCloudStub({ signedIn: false })
      const { listener, changes, store } = await listen(cloud)

      await until(() => operationsSent(cloud.requests).includes('LibraryGeneration'))
      const [stream] = cloud.streams
      stream.write(RECORDED_EVENTS)
      stream.write('event: libUpdateV2\ndata: {"latestGeneration":"soon","entriesChanged":["My novel"]}\n\n')
      await until(() => changes.length === 4 && store.list().some(({ level }) => level === 'error'))
      await listener.close()

      store.list().forEach(({ content, context }) => {
        const log = JSON.stringify({ content, context })
        expect(log).not.toContain('events-id-fixture')
        expect(log).not.toContain('/doc/v2/events')
        expect(log).not.toMatch(UUID)
        expect(log).not.toContain('My novel')
      })
    })
  })
})
