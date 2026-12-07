import { jest } from '@jest/globals'
import { BaseEvent, EventFailed } from '../../../src/lib/events/index.js'
import { Logger, MemoryLogStore } from '../../../src/lib/logging/index.js'
import { EventRouter, MessagingError } from '../../../src/lib/messaging/index.js'
import { FakeBrowser } from '../../support/browser/fake_runtime.js'
import { levelsLogged } from '../../support/logging.js'

const LINK = 'https://site.example/private/report-fixture.pdf'

class StartDownload extends BaseEvent {
  static {
    this.named('test.router.startDownload')
    this.field('link', String, { required: true })
  }
}

class DownloadStarted extends BaseEvent {
  static {
    this.named('test.router.downloadStarted')
    this.field('link', String, { required: true })
  }
}

// A listening router in a background, a popup to send from, and the store of the router's logs.
function aRouter () {
  const browser = new FakeBrowser()
  const background = browser.background()
  const store = new MemoryLogStore()
  const router = new EventRouter({ runtime: background, logger: new Logger({ store }) })
  router.listen()
  return { browser, background, popup: browser.page('popup/index.html'), router, store }
}

const startFrom = sender => new StartDownload({ link: LINK }, { sender })
const startedIn = message => new DownloadStarted({ link: message.payload.link }, { replyTo: message.eventId, sender: 'background' })
const failedReplyTo = start => ({ name: EventFailed.definition.name, replyTo: start.eventId, payload: { reason: 'INTERNAL' } })

// What a log line shows: its text and its context.
const logged = store => store.list().map(({ content, context }) => `${content} ${JSON.stringify(context)}`)

describe('EventRouter', () => {
  describe('#handle', () => {
    test('raises a MessagingError for a name that already has a handler', () => {
      const { router } = aRouter()
      router.handle(StartDownload.definition.name, startedIn)

      expect(() => router.handle(StartDownload.definition.name, startedIn)).toThrow(MessagingError)
    })
  })

  describe('#listen', () => {
    test('gives an event to its handler with the page that sent it, and sends back its reply', async () => {
      const { popup, router } = aRouter()
      const handler = jest.fn(startedIn)
      router.handle(StartDownload.definition.name, handler)
      const start = startFrom('popup')

      const reply = await popup.sendMessage(start.toMessage())

      expect(handler).toHaveBeenCalledWith(start.toMessage(), { sender: 'popup' })
      expect(reply).toMatchObject({ name: DownloadStarted.definition.name, replyTo: start.eventId, payload: { link: LINK } })
    })

    test('gives the handler the page that sent it, whatever the message says', async () => {
      const { browser, router } = aRouter()
      const handler = jest.fn(startedIn)
      router.handle(StartDownload.definition.name, handler)

      await browser.page('side_panel/index.html').sendMessage(startFrom('background').toMessage())

      expect(handler).toHaveBeenCalledWith(expect.anything(), { sender: 'sidePanel' })
    })

    test.each([
      ['a content script', browser => browser.contentScript('https://site.example/')],
      ['another extension', browser => browser.otherExtensionPage('popup/index.html')]
    ])('replies to an event from %s with an EventFailed, and logs a warning', async (_, contextIn) => {
      const { browser, router, store } = aRouter()
      const handler = jest.fn(startedIn)
      router.handle(StartDownload.definition.name, handler)
      const start = startFrom('popup')

      const reply = await contextIn(browser).sendMessage(start.toMessage())

      expect(handler).not.toHaveBeenCalled()
      expect(reply).toMatchObject(failedReplyTo(start))
      expect(levelsLogged(store)).toEqual(['warn'])
    })

    test('replies to an event with no handler with an EventFailed, and logs a warning', async () => {
      const { popup, store } = aRouter()
      const start = startFrom('popup')

      const reply = await popup.sendMessage(start.toMessage())

      expect(reply).toMatchObject(failedReplyTo(start))
      expect(levelsLogged(store)).toEqual(['warn'])
    })

    test.each([
      ['rejects', async () => { throw new Error(`no download of ${LINK}`) }],
      ['returns nothing', () => undefined],
      ['returns something that is not an event', message => message],
      ['returns an event that is not valid', message => new DownloadStarted({}, { replyTo: message.eventId, sender: 'background' })],
      ['returns an event replying to another', () => new DownloadStarted({ link: LINK }, { replyTo: 'another-event', sender: 'background' })]
    ])('replies with an EventFailed and logs an error when the handler %s', async (_, handler) => {
      const { popup, router, store } = aRouter()
      router.handle(StartDownload.definition.name, handler)
      const start = startFrom('popup')

      const reply = await popup.sendMessage(start.toMessage())

      expect(reply).toMatchObject(failedReplyTo(start))
      expect(levelsLogged(store)).toEqual(['error'])
    })

    test('leaves messages of another kind to other listeners', async () => {
      const { background, popup, router } = aRouter()
      const handler = jest.fn(startedIn)
      router.handle(StartDownload.definition.name, handler)
      background.onMessage.addListener((message, sender, sendResponse) => { sendResponse('transfer-progress-fixture') })

      const reply = await popup.sendMessage({ ...startFrom('popup').toMessage(), kind: 'transfer' })

      expect(handler).not.toHaveBeenCalled()
      expect(reply).toBe('transfer-progress-fixture')
    })

    test('never logs a payload value', async () => {
      const { browser, popup, router, store } = aRouter()
      router.handle(StartDownload.definition.name, async () => { throw new Error(`no download of ${LINK}`) })

      await popup.sendMessage(startFrom('popup').toMessage())
      await browser.contentScript('https://site.example/').sendMessage(startFrom('popup').toMessage())
      await popup.sendMessage(new DownloadStarted({ link: LINK }, { sender: 'popup' }).toMessage())

      expect(levelsLogged(store)).toEqual(['error', 'warn', 'warn'])
      logged(store).forEach(line => expect(line).not.toContain(LINK))
    })
  })
})
