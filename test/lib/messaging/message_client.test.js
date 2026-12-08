import { jest } from '@jest/globals'
import { BaseEvent, EventFailed, EventRejected } from '../../../src/lib/events/index.js'
import { Logger, MemoryLogStore } from '../../../src/lib/logging/index.js'
import { MessageClient, MessagingError } from '../../../src/lib/messaging/index.js'
import { FakeBrowser } from '../../support/browser/fake_runtime.js'
import { levelsLogged } from '../../support/logging.js'

const TIMEOUT_MS = 1_000

class StartDownload extends BaseEvent {
  static {
    this.named('test.client.startDownload')
    this.field('link', String, { required: true })
  }
}

class DownloadStarted extends BaseEvent {
  static {
    this.named('test.client.downloadStarted')
    this.field('id', String, { required: true })
  }
}

class NoAccount extends BaseEvent {
  static {
    this.named('test.client.noAccount')
  }
}

class DownloadChanged extends BaseEvent {
  static {
    this.named('test.client.downloadChanged')
    this.field('id', String, { required: true })
  }
}

// A popup's client, the browser it runs in, the popup's runtime and the background's, and the store of the client's logs.
function aClient () {
  const browser = new FakeBrowser()
  const background = browser.background()
  const popup = browser.page('popup/index.html')
  const store = new MemoryLogStore()
  const client = new MessageClient({ runtime: popup, sender: 'popup', logger: new Logger({ store }), timeoutMs: TIMEOUT_MS })
  return { browser, background, popup, client, store }
}

// Makes the background reply to every event with what `replyTo(message)` returns.
function replying (background, replyTo) {
  background.onMessage.addListener((message, sender, sendResponse) => {
    sendResponse(replyTo(message))
    return true
  })
}

// Makes the background keep every channel open without replying; resolves when it receives an event.
const neverReplying = background => new Promise(resolve => background.onMessage.addListener(() => {
  resolve()
  return true
}))

const start = () => new StartDownload({ link: 'https://site.example/report.pdf' }, { sender: 'popup' })
const started = message => new DownloadStarted({ id: 'd1' }, { replyTo: message.eventId, sender: 'background' }).toMessage()
const changed = (context = {}) => new DownloadChanged({ id: 'd1' }, { sender: 'background', ...context })

describe('MessageClient', () => {
  describe('#sender', () => {
    test('is the page it runs in', () => {
      expect(aClient().client.sender).toBe('popup')
    })
  })

  describe('#send', () => {
    test('sends the event and resolves with the reply as an instance of its class', async () => {
      const { background, popup, client } = aClient()
      replying(background, started)
      const event = start()

      const reply = await client.send(event, [DownloadStarted, NoAccount])

      expect(popup.sentMessages).toEqual([event.toMessage()])
      expect(reply).toBeInstanceOf(DownloadStarted)
      expect(reply.id).toBe('d1')
      expect(reply.replyTo).toBe(event.eventId)
      expect(reply.sender).toBe('background')
    })

    test.each([
      ['EventRejected', EventRejected, message => new EventRejected({ validationErrors: [{ owner: 'StartDownload', field: 'link', rule: 'required' }] }, { replyTo: message.eventId, sender: 'background' })],
      ['EventFailed', EventFailed, message => new EventFailed({ reason: 'INTERNAL' }, { replyTo: message.eventId, sender: 'background' })]
    ])('resolves with an %s reply, which any event may get', async (_, Reply, reply) => {
      const { background, client } = aClient()
      replying(background, message => reply(message).toMessage())

      expect(await client.send(start(), [DownloadStarted])).toBeInstanceOf(Reply)
    })

    test('resolves with an EventRejected at once for an event that does not validate, and sends nothing', async () => {
      const { background, popup, client } = aClient()
      replying(background, started)
      const event = new StartDownload({}, { sender: 'popup' })

      const reply = await client.send(event, [DownloadStarted])

      expect(reply).toBeInstanceOf(EventRejected)
      expect(reply).toMatchObject({ replyTo: event.eventId, sender: 'popup' })
      expect(reply.validationErrors.map(({ field, rule }) => ({ field, rule }))).toEqual([{ field: 'link', rule: 'required' }])
      expect(popup.sentMessages).toEqual([])
    })

    test('resolves with an EventFailed NO_REPLY when the channel closes before a reply', async () => {
      const { background, client, store } = aClient()
      const received = neverReplying(background)
      const event = start()

      const sending = client.send(event, [DownloadStarted])
      await received
      background.close()
      const reply = await sending

      expect(reply).toBeInstanceOf(EventFailed)
      expect(reply).toMatchObject({ reason: 'NO_REPLY', replyTo: event.eventId, sender: 'popup' })
      expect(levelsLogged(store)).toEqual(['warn'])
    })

    test('resolves with an EventFailed NO_REPLY when no background receives it', async () => {
      const { client } = aClient()

      expect(await client.send(start(), [DownloadStarted])).toMatchObject({ reason: 'NO_REPLY' })
    })

    test('resolves with an EventFailed NO_REPLY when no reply comes in time', async () => {
      jest.useFakeTimers()
      try {
        const { background, client } = aClient()
        neverReplying(background)

        const sending = client.send(start(), [DownloadStarted])
        await jest.advanceTimersByTimeAsync(TIMEOUT_MS)

        expect(await sending).toMatchObject({ reason: 'NO_REPLY' })
      } finally {
        jest.useRealTimers()
      }
    })

    test.each([
      ['of a name it may not get', message => new NoAccount({}, { replyTo: message.eventId, sender: 'background' }).toMessage()],
      ['that does not validate', message => new DownloadStarted({}, { replyTo: message.eventId, sender: 'background' }).toMessage()],
      ['with a field its event does not carry', message => ({ ...started(message), payload: { id: 'd1', secret: 'x' } })],
      ['replying to another event', () => started({ eventId: 'another-event' })]
    ])('resolves with an EventFailed INTERNAL, and logs an error, for a reply %s', async (_, reply) => {
      const { background, client, store } = aClient()
      replying(background, reply)
      const event = start()

      const failed = await client.send(event, [DownloadStarted])

      expect(failed).toBeInstanceOf(EventFailed)
      expect(failed).toMatchObject({ reason: 'INTERNAL', replyTo: event.eventId, sender: 'popup' })
      expect(levelsLogged(store)).toEqual(['error'])
    })
  })

  describe('#subscribe', () => {
    test('calls the handler with each event of its class, as an instance', async () => {
      const { background, client } = aClient()
      const handler = jest.fn()
      client.subscribe(DownloadChanged, handler)

      await background.sendMessage(changed().toMessage())

      expect(handler).toHaveBeenCalledTimes(1)
      expect(handler.mock.calls[0][0]).toBeInstanceOf(DownloadChanged)
      expect(handler.mock.calls[0][0]).toMatchObject({ id: 'd1', sender: 'background' })
    })

    test('calls every subscriber of the class', async () => {
      const { background, client } = aClient()
      const first = jest.fn()
      const second = jest.fn()
      client.subscribe(DownloadChanged, first)
      client.subscribe(DownloadChanged, second)

      await background.sendMessage(changed().toMessage())

      expect(first).toHaveBeenCalledTimes(1)
      expect(second).toHaveBeenCalledTimes(1)
    })

    test.each([
      ['events of another name', () => new DownloadStarted({ id: 'd1' }, { sender: 'background' }).toMessage()],
      ['replies', () => changed({ replyTo: 'e1' }).toMessage()],
      ['events that do not validate', () => new DownloadChanged({}, { sender: 'background' }).toMessage()],
      ['messages of another kind', () => ({ ...changed().toMessage(), kind: 'transfer' })]
    ])('ignores %s', async (_, message) => {
      const { background, client } = aClient()
      const handler = jest.fn()
      client.subscribe(DownloadChanged, handler)

      await background.sendMessage(message())

      expect(handler).not.toHaveBeenCalled()
    })

    test.each([
      ['another extension', browser => browser.otherExtensionPage('popup/index.html')],
      ['a web page', browser => browser.contentScript('https://site.example/')]
    ])('ignores events from %s', async (_, contextIn) => {
      const { browser, popup, client } = aClient()
      const handler = jest.fn()
      client.subscribe(DownloadChanged, handler)
      // A content script's runtime messages never reach pages: deliver its sender's information by hand
      const { sender } = contextIn(browser)
      const [listener] = popup.listeners

      listener(changed().toMessage(), sender, () => {})

      expect(handler).not.toHaveBeenCalled()
    })

    test('returns a function that stops the handler receiving events', async () => {
      const { background, client } = aClient()
      const unsubscribed = jest.fn()
      const subscribed = jest.fn()
      const unsubscribe = client.subscribe(DownloadChanged, unsubscribed)
      client.subscribe(DownloadChanged, subscribed)

      unsubscribe()
      await background.sendMessage(changed().toMessage())

      expect(unsubscribed).not.toHaveBeenCalled()
      expect(subscribed).toHaveBeenCalledTimes(1)
    })

    test('receives the events another page publishes', async () => {
      const { browser, client } = aClient()
      const handler = jest.fn()
      client.subscribe(DownloadChanged, handler)
      const manager = new MessageClient({ runtime: browser.page('manager/index.html'), sender: 'manager', logger: new Logger({ store: new MemoryLogStore() }) })

      await manager.publish(changed({ sender: 'manager' }))

      expect(handler).toHaveBeenCalledWith(expect.objectContaining({ id: 'd1', sender: 'manager' }))
    })
  })

  describe('#publish', () => {
    test('sends the event to the other open pages, not to its own', async () => {
      const { browser, client } = aClient()
      const own = jest.fn()
      const other = jest.fn()
      client.subscribe(DownloadChanged, own)
      new MessageClient({ runtime: browser.page('side_panel/index.html'), sender: 'sidePanel', logger: new Logger({ store: new MemoryLogStore() }) })
        .subscribe(DownloadChanged, other)

      await client.publish(changed({ sender: 'popup' }))

      expect(other).toHaveBeenCalledTimes(1)
      expect(other.mock.calls[0][0]).toBeInstanceOf(DownloadChanged)
      expect(own).not.toHaveBeenCalled()
    })

    test('resolves when no other page is open', async () => {
      const { client } = aClient()

      await expect(client.publish(changed({ sender: 'popup' }))).resolves.toBeUndefined()
    })

    test.each([
      ['does not validate', () => new DownloadChanged({}, { sender: 'popup' })],
      ['is a reply', () => changed({ replyTo: 'e1', sender: 'popup' })]
    ])('refuses an event that %s', async (_, event) => {
      const { client } = aClient()

      await expect(client.publish(event())).rejects.toBeInstanceOf(MessagingError)
    })
  })
})
