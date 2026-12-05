import { AccessLostError, NetworkError, ProtocolError } from '../../../../src/lib/remarkable_cloud/events_api/errors.js'
import { EventStream } from '../../../../src/lib/remarkable_cloud/events_api/event_stream.js'
import { StreamEvent } from '../../../../src/lib/remarkable_cloud/events_api/stream_event.js'
import { WebApi } from '../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import {
  EVENTS_ADDRESS_URL,
  LOGIN_URL,
  STREAM_ADDRESS_PREFIX,
  answer,
  jsonAnswer,
  webApiClients,
  webCloudStub
} from '../../../support/remarkable_cloud/web_cloud_stub.js'

const addressRequests = (requests) => requests.filter(({ url }) => url === EVENTS_ADDRESS_URL)
const streamRequests = (requests) => requests.filter(({ url }) => url.startsWith(STREAM_ADDRESS_PREFIX))

// Opens a stream on `cloud`, as the listener does.
function openOn (cloud) {
  const { httpClient, session } = webApiClients({ fetch: cloud.fetch })
  return EventStream.open({ httpClient, session, fetch: cloud.fetch })
}

// The cloud, answering the events address with `sseUrl`.
function aCloudGivingTheAddress (sseUrl, cloud = webCloudStub()) {
  const fetch = async (url, init = {}) => url === EVENTS_ADDRESS_URL ? jsonAnswer({ sseUrl }, { url }) : cloud.fetch(url, init)
  return { ...cloud, fetch }
}

// The cloud, answering the stream's address with `status`.
function aCloudWhoseStreamAnswers (status, cloud = webCloudStub()) {
  const fetch = async (url, init = {}) => url.startsWith(STREAM_ADDRESS_PREFIX) ? answer({ status, url }) : cloud.fetch(url, init)
  return { ...cloud, fetch }
}

// An open stream on a new cloud, and the stub's side of it, which the test writes to.
async function anOpenStream () {
  const cloud = webCloudStub()
  const stream = await openOn(cloud)
  return { stream, served: await cloud.openedStream(0) }
}

describe('EventStream', () => {
  describe('.open', () => {
    test('asks for a new address with the web login, and opens the stream on it without', async () => {
      const cloud = webCloudStub()

      const stream = await openOn(cloud)

      expect(stream.isOpen).toBe(true)
      expect(addressRequests(cloud.requests).map(({ credentials }) => credentials)).toEqual(['include'])
      expect(streamRequests(cloud.requests).map(({ credentials }) => credentials)).toEqual(['omit'])
    })

    test('asks for a new address each time it opens', async () => {
      const cloud = webCloudStub()

      await openOn(cloud)
      await openOn(cloud)

      const [first, second] = streamRequests(cloud.requests).map(({ url }) => url)
      expect(second).not.toBe(first)
    })

    test('renews the web session once when the address answers 401', async () => {
      const cloud = webCloudStub({ signedIn: false })

      await openOn(cloud)

      expect(cloud.requests.filter(({ url }) => url === LOGIN_URL)).toHaveLength(1)
      expect(addressRequests(cloud.requests)).toHaveLength(2)
    })

    test('throws an AccessLostError when still signed out after renewing', async () => {
      const cloud = webCloudStub({ signedIn: false, login: 'renews-without-signing-in' })

      const opening = openOn(cloud)

      await expect(opening).rejects.toThrow(AccessLostError)
      await expect(opening).rejects.toMatchObject({ reason: 'signed-out' })
      expect(cloud.streams).toEqual([])
    })

    test.each([
      [404, ProtocolError, WebApi.ProtocolError],
      [503, NetworkError, WebApi.NetworkError]
    ])('turns the WebApi error of an address answering %i into the EventsApi error of its kind, with its cause', async (status, Kind, WebApiKind) => {
      const cloud = webCloudStub()
      const fetch = async (url, init = {}) => url === EVENTS_ADDRESS_URL ? answer({ status, url }) : cloud.fetch(url, init)

      const error = await openOn({ ...cloud, fetch }).catch((error) => error)

      expect(error).toBeInstanceOf(Kind)
      expect(error.cause).toBeInstanceOf(WebApiKind)
    })

    test('throws a ProtocolError when the address answers another status', async () => {
      const cloud = webCloudStub()
      const fetch = async (url, init = {}) => url === EVENTS_ADDRESS_URL ? answer({ status: 302, url }) : cloud.fetch(url, init)

      await expect(openOn({ ...cloud, fetch })).rejects.toThrow(ProtocolError)
    })

    test.each([
      ['not an address', 'events-id-fixture'],
      ['an HTTP address', 'http://web.eu.tectonic.remarkable.com/doc/v2/events/events-id-fixture'],
      ['on another host', 'https://web.us.tectonic.remarkable.com/doc/v2/events/events-id-fixture']
    ])('throws a ProtocolError, before connecting, when the address is %s', async (_, sseUrl) => {
      const cloud = aCloudGivingTheAddress(sseUrl)

      await expect(openOn(cloud)).rejects.toThrow(ProtocolError)
      expect(streamRequests(cloud.requests)).toEqual([])
      expect(cloud.requests.map(({ url }) => new URL(url).host)).not.toContain('web.us.tectonic.remarkable.com')
    })

    test('never puts the address in the error when the address is on another host', async () => {
      const cloud = aCloudGivingTheAddress('https://web.us.tectonic.remarkable.com/doc/v2/events/events-id-fixture')

      await expect(openOn(cloud)).rejects.toThrow(expect.objectContaining({
        name: 'EventsApi.ProtocolError',
        message: expect.not.stringContaining('events-id-fixture')
      }))
    })

    test.each([403, 500, 503])('throws a NetworkError, worth trying again, when the stream answers %i', async (status) => {
      await expect(openOn(aCloudWhoseStreamAnswers(status))).rejects.toThrow(NetworkError)
    })

    test('throws a ProtocolError when the stream answers another status', async () => {
      await expect(openOn(aCloudWhoseStreamAnswers(404))).rejects.toThrow(ProtocolError)
    })

    test('throws a NetworkError when the stream does not answer', async () => {
      const cloud = webCloudStub()
      const fetch = async (url, init = {}) => {
        if (url.startsWith(STREAM_ADDRESS_PREFIX)) throw new TypeError('Failed to fetch')
        return cloud.fetch(url, init)
      }

      await expect(openOn({ ...cloud, fetch })).rejects.toThrow(NetworkError)
    })
  })

  describe('#listenToNextEvent', () => {
    test('waits for the next event the server sends', async () => {
      const { stream, served } = await anOpenStream()

      const next = stream.listenToNextEvent()
      served.write('event: libUpdate\ndata: 1796296310992930\n\n')

      await expect(next).resolves.toStrictEqual(new StreamEvent({ type: 'libUpdate', data: '1796296310992930' }))
    })

    test('hands out the events of one piece of text one at a time, in order', async () => {
      const { stream, served } = await anOpenStream()

      served.write('event: libUpdate\ndata: 1\n\nevent: timeout\ndata: \n\n')

      expect((await stream.listenToNextEvent()).type).toBe('libUpdate')
      expect((await stream.listenToNextEvent()).type).toBe('timeout')
    })

    test('reads an event that arrives in several pieces', async () => {
      const { stream, served } = await anOpenStream()

      const next = stream.listenToNextEvent()
      served.write('event: libUp')
      served.write('date\ndata: 1\n')
      served.write('\n')

      await expect(next).resolves.toStrictEqual(new StreamEvent({ type: 'libUpdate', data: '1' }))
    })

    test('answers null, and the stream is no longer open, once the server ends it', async () => {
      const { stream, served } = await anOpenStream()

      served.end()

      await expect(stream.listenToNextEvent()).resolves.toBeNull()
      expect(stream.isOpen).toBe(false)
      await expect(stream.listenToNextEvent()).resolves.toBeNull()
    })

    test('throws a NetworkError, and the stream is no longer open, when it breaks off', async () => {
      const { stream, served } = await anOpenStream()

      served.breakOff()

      await expect(stream.listenToNextEvent()).rejects.toThrow(NetworkError)
      expect(stream.isOpen).toBe(false)
    })
  })

  describe('#isOpen', () => {
    test('is true once opened, until the stream ends or is closed', async () => {
      const { stream } = await anOpenStream()

      expect(stream.isOpen).toBe(true)
      await stream.close()
      expect(stream.isOpen).toBe(false)
    })
  })

  describe('#close', () => {
    test('stops reading: the server\'s side is cancelled, and nothing more is handed out', async () => {
      const { stream, served } = await anOpenStream()

      served.write('event: libUpdate\ndata: 1\n\nevent: libUpdate\ndata: 2\n\n')
      await stream.listenToNextEvent()
      await stream.close()

      expect(served.open).toBe(false)
      await expect(stream.listenToNextEvent()).resolves.toBeNull()
    })

    test('can be called on a stream that already broke off', async () => {
      const { stream, served } = await anOpenStream()

      served.breakOff()
      await stream.listenToNextEvent().catch(() => undefined)

      await expect(stream.close()).resolves.toBeUndefined()
    })
  })
})
