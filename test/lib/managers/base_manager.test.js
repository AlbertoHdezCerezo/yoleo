import { jest } from '@jest/globals'
import { DeclarationError } from '../../../src/lib/declarations/index.js'
import { BaseEvent, EventFailed, EventRejected } from '../../../src/lib/events/index.js'
import { Logger, MemoryLogStore } from '../../../src/lib/logging/index.js'
import { BaseManager, ManagerError } from '../../../src/lib/managers/index.js'
import { EventBroadcaster, EventRouter, MessageClient } from '../../../src/lib/messaging/index.js'
import { FakeBrowser } from '../../support/browser/fake_runtime.js'
import { levelsLogged } from '../../support/logging.js'

const LINK = 'https://site.example/private/report-fixture.pdf'

class StartDownload extends BaseEvent {
  static {
    this.named('test.manager.startDownload')
    this.field('link', String, { required: true })
  }
}

class DownloadStarted extends BaseEvent {
  static {
    this.named('test.manager.downloadStarted')
    this.field('link', String, { required: true })
  }
}

class NoAccount extends BaseEvent {
  static {
    this.named('test.manager.noAccount')
    this.field('code', String)
  }
}

class DownloadChanged extends BaseEvent {
  static {
    this.named('test.manager.downloadChanged')
    this.field('id', String, { required: true })
  }
}

class NoAccountError extends Error {}
class AccountRemovedError extends NoAccountError {}

// What StartManager#run does, set by each spec; `this` is the manager.
let work

class StartManager extends BaseManager {
  static {
    this.triggeredBy(StartDownload)
    this.repliesWith(DownloadStarted, NoAccount)
    this.rescues(NoAccountError, NoAccount, error => ({ code: error.code }))
    this.rescues(AccountRemovedError, DownloadStarted, () => ({ link: 'never-used-fixture' }))
  }

  async run (event) {
    return work.call(this, event)
  }
}

class NoRunManager extends BaseManager {
  static {
    this.triggeredBy(StartDownload)
  }
}

class TriggerlessManager extends BaseManager {}

const started = function (event) { return this.reply(DownloadStarted, { link: event.link }) }

// A background with a manager's logs, its broadcaster and a router, a popup with its client, and the browser.
function aBackground () {
  const browser = new FakeBrowser()
  const background = browser.background()
  const popup = browser.page('action/index.html')
  const store = new MemoryLogStore()
  const logger = new Logger({ store })
  const broadcaster = new EventBroadcaster({ runtime: background, logger })
  const router = new EventRouter({ runtime: background, logger })
  const client = new MessageClient({ runtime: popup, sender: 'popup', logger })
  return { browser, background, popup, store, logger, broadcaster, router, client }
}

// What StartManager replies to a StartDownload from the popup, handled directly.
async function replyTo (start, { logger, broadcaster } = aBackground()) {
  return new StartManager({ broadcaster, logger }).handle(start.toMessage(), { sender: 'popup' })
}

const startFromPopup = (fields = { link: LINK }) => new StartDownload(fields, { sender: 'popup' })

// What a log line shows: its text and its context.
const logged = store => store.list().map(({ content, context }) => `${content} ${JSON.stringify(context)}`)

beforeEach(() => {
  work = started
})

describe('BaseManager', () => {
  describe('.trigger', () => {
    test('sends the trigger with the page as sender, and resolves with the reply as an instance of its class', async () => {
      const { broadcaster, logger, popup, router, client } = aBackground()
      router.handle(StartDownload.definition.name, (message, context) => new StartManager({ broadcaster, logger }).handle(message, context))
      router.listen()

      const reply = await StartManager.trigger(client, { link: LINK })

      expect(popup.sentMessages).toEqual([expect.objectContaining({ name: StartDownload.definition.name, sender: 'popup', payload: { link: LINK } })])
      expect(reply).toBeInstanceOf(DownloadStarted)
      expect(reply).toMatchObject({ link: LINK, replyTo: popup.sentMessages[0].eventId })
    })

    test('resolves with an EventRejected, and sends nothing, when the fields do not validate', async () => {
      const { popup, client } = aBackground()

      const reply = await StartManager.trigger(client, {})

      expect(reply).toBeInstanceOf(EventRejected)
      expect(reply.validationErrors).toEqual([expect.objectContaining({ field: 'link', rule: 'required' })])
      expect(popup.sentMessages).toEqual([])
    })

    test('raises a DeclarationError when the manager has no trigger', async () => {
      const { client } = aBackground()

      await expect(TriggerlessManager.trigger(client, {})).rejects.toThrow(DeclarationError)
    })
  })

  describe('constructor', () => {
    test('raises a DeclarationError when the manager has no trigger', () => {
      const { broadcaster, logger } = aBackground()

      expect(() => new TriggerlessManager({ broadcaster, logger })).toThrow(DeclarationError)
    })
  })

  describe('#services', () => {
    test('are the services it is given', () => {
      const { broadcaster, logger } = aBackground()
      const services = Object.freeze({ cloud: {}, transfers: {} })

      expect(new StartManager({ broadcaster, logger, services }).services).toBe(services)
    })

    test('are none, frozen, when it is given none', () => {
      const { broadcaster, logger } = aBackground()
      const { services } = new StartManager({ broadcaster, logger })

      expect(services).toEqual({})
      expect(Object.isFrozen(services)).toBe(true)
    })
  })

  describe('#handle', () => {
    test('runs with the trigger built and validated, its sender and eventId included', async () => {
      const run = jest.fn(started)
      work = run
      const start = startFromPopup()

      await replyTo(start)

      expect(run).toHaveBeenCalledTimes(1)
      const [event] = run.mock.calls[0]
      expect(event).toBeInstanceOf(StartDownload)
      expect(event).toMatchObject({ link: LINK, sender: 'popup', eventId: start.eventId, errors: [] })
    })

    test("returns run's reply, from the background, replying to the trigger", async () => {
      const start = startFromPopup()

      const reply = await replyTo(start)

      expect(reply).toBeInstanceOf(DownloadStarted)
      expect(reply).toMatchObject({ link: LINK, replyTo: start.eventId, sender: 'background' })
    })

    test('replies to a trigger that does not validate with an EventRejected, without running', async () => {
      const run = jest.fn(started)
      work = run
      const start = startFromPopup({})

      const reply = await replyTo(start)

      expect(run).not.toHaveBeenCalled()
      expect(reply).toBeInstanceOf(EventRejected)
      expect(reply).toMatchObject({ replyTo: start.eventId, sender: 'background' })
      expect(reply.validationErrors).toEqual([expect.objectContaining({ field: 'link', rule: 'required' })])
    })

    test('replies to a rescued exception with its reply and its fields, and logs it as info', async () => {
      const background = aBackground()
      work = () => { throw Object.assign(new NoAccountError(), { code: 'NO_ACCOUNT' }) }
      const start = startFromPopup()

      const reply = await replyTo(start, background)

      expect(reply).toBeInstanceOf(NoAccount)
      expect(reply).toMatchObject({ code: 'NO_ACCOUNT', replyTo: start.eventId, sender: 'background' })
      expect(levelsLogged(background.store)).toEqual(['info'])
    })

    test('rescues a subclass of a rescued exception with the first rescue that matches it', async () => {
      work = () => { throw new AccountRemovedError() }

      const reply = await replyTo(startFromPopup())

      expect(reply).toBeInstanceOf(NoAccount)
    })

    test.each([
      ['throws an exception it does not rescue', () => { throw new Error(`no download of ${LINK}`) }],
      ['replies with an event it does not declare', function () { return this.reply(DownloadChanged, { id: 'd1' }) }],
      ['replies with an event that does not validate', function () { return this.reply(DownloadStarted, {}) }]
    ])('replies with an EventFailed (INTERNAL), and logs an error, when run %s', async (_, failingWork) => {
      const background = aBackground()
      work = failingWork
      const start = startFromPopup()

      const reply = await replyTo(start, background)

      expect(reply).toBeInstanceOf(EventFailed)
      expect(reply).toMatchObject({ reason: 'INTERNAL', replyTo: start.eventId, sender: 'background' })
      expect(levelsLogged(background.store)).toEqual(['error'])
    })

    test('logs the stack of an exception it does not rescue', async () => {
      const background = aBackground()
      work = () => { throw new Error('unexpected') }

      await replyTo(startFromPopup(), background)

      expect(background.store.list()[0].context.stack).toEqual(expect.any(String))
      expect(background.store.list()[0].context.stack).not.toBe('')
    })

    test('never logs a payload value', async () => {
      const background = aBackground()

      work = () => { throw new Error(`no download of ${LINK}`) }
      await replyTo(startFromPopup(), background)
      work = () => { throw Object.assign(new NoAccountError(`no account for ${LINK}`), { code: 'NO_ACCOUNT' }) }
      await replyTo(startFromPopup(), background)
      work = function () { return this.reply(DownloadStarted, {}) }
      await replyTo(startFromPopup(), background)
      await replyTo(startFromPopup({ link: '' }), background)

      expect(levelsLogged(background.store)).toEqual(['error', 'info', 'error', 'info'])
      logged(background.store).forEach(line => expect(line).not.toContain(LINK))
    })
  })

  describe('#run', () => {
    test('raises a ManagerError when the manager does not define it', async () => {
      const { broadcaster, logger } = aBackground()

      await expect(new NoRunManager({ broadcaster, logger }).run(startFromPopup())).rejects.toThrow(ManagerError)
    })
  })

  describe('#reply', () => {
    test('raises a ManagerError for an event the manager does not declare', async () => {
      let replyWithUndeclared
      work = function (event) {
        replyWithUndeclared = () => this.reply(DownloadChanged, { id: 'd1' })
        return started.call(this, event)
      }

      await replyTo(startFromPopup())

      expect(replyWithUndeclared).toThrow(ManagerError)
    })

    test.each([
      ['EventRejected', EventRejected, { validationErrors: [{ owner: 'StartDownload', field: 'link', rule: 'required' }] }],
      ['EventFailed', EventFailed, { reason: 'INTERNAL' }]
    ])('may reply with %s without declaring it', async (_, Event, fields) => {
      work = function () { return this.reply(Event, fields) }
      const start = startFromPopup()

      const reply = await replyTo(start)

      expect(reply).toBeInstanceOf(Event)
      expect(reply.replyTo).toBe(start.eventId)
    })
  })

  describe('#publish', () => {
    test('reaches the pages', async () => {
      const { broadcaster, logger, client } = aBackground()
      const received = jest.fn()
      client.subscribe(DownloadChanged, received)

      await new StartManager({ broadcaster, logger }).publish(new DownloadChanged({ id: 'd1' }, { sender: 'background' }))

      expect(received).toHaveBeenCalledWith(expect.objectContaining({ id: 'd1' }))
      expect(received.mock.calls[0][0]).toBeInstanceOf(DownloadChanged)
    })
  })
})
