import { DeclarationError } from '../../../src/lib/declarations/index.js'
import { BaseEvent } from '../../../src/lib/events/index.js'
import { Logger, MemoryLogStore } from '../../../src/lib/logging/index.js'
import { BaseManager, Initializer } from '../../../src/lib/managers/index.js'
import { EventBroadcaster, EventRouter, MessagingError } from '../../../src/lib/messaging/index.js'
import { FakeBrowser } from '../../support/browser/fake_runtime.js'

class StartDownload extends BaseEvent {
  static {
    this.named('test.initializer.startDownload')
  }
}

class DownloadStarted extends BaseEvent {
  static {
    this.named('test.initializer.downloadStarted')
  }
}

class Disconnect extends BaseEvent {
  static {
    this.named('test.initializer.disconnect')
  }
}

class Disconnected extends BaseEvent {
  static {
    this.named('test.initializer.disconnected')
  }
}

// The services every manager that ran was given, in the order they ran.
let servicesGiven = []

class StartManager extends BaseManager {
  static {
    this.triggeredBy(StartDownload)
    this.repliesWith(DownloadStarted)
  }

  async run () {
    servicesGiven.push(this.services)
    return this.reply(DownloadStarted)
  }
}

class StartAgainManager extends StartManager {}

class DisconnectManager extends BaseManager {
  static {
    this.triggeredBy(Disconnect)
    this.repliesWith(Disconnected)
  }

  async run () {
    servicesGiven.push(this.services)
    return this.reply(Disconnected)
  }
}

class TriggerlessManager extends BaseManager {}

// A manager that runs in the page: a plain class, called directly.
class ListManager {
  static async call () {
    return []
  }
}

// An initialiser for the managers in a background, and a popup to trigger them from.
function anInitializer (managers, services) {
  const browser = new FakeBrowser()
  const background = browser.background()
  const logger = new Logger({ store: new MemoryLogStore() })
  const router = new EventRouter({ runtime: background, logger })
  const broadcaster = new EventBroadcaster({ runtime: background, logger })
  return { background, router, popup: browser.page('action/index.html'), initializer: new Initializer({ managers, router, broadcaster, logger, services }) }
}

beforeEach(() => {
  servicesGiven = []
})

describe('Initializer', () => {
  describe('#start', () => {
    test('gives every manager the same services, frozen', async () => {
      const cloud = {}
      const transfers = {}
      const { popup, initializer } = anInitializer({ Downloads: { Start: StartManager }, Account: { Disconnect: DisconnectManager } }, { cloud, transfers })

      initializer.start()
      await popup.sendMessage(new StartDownload({}, { sender: 'popup' }).toMessage())
      await popup.sendMessage(new StartDownload({}, { sender: 'popup' }).toMessage())
      await popup.sendMessage(new Disconnect({}, { sender: 'popup' }).toMessage())

      expect(servicesGiven).toHaveLength(3)
      servicesGiven.forEach(services => expect(services).toBe(servicesGiven[0]))
      expect(servicesGiven[0]).toEqual({ cloud, transfers })
      expect(servicesGiven[0].cloud).toBe(cloud)
      expect(Object.isFrozen(servicesGiven[0])).toBe(true)
    })

    test('gives every manager no services when it is given none', async () => {
      const { popup, initializer } = anInitializer({ Downloads: { Start: StartManager } })

      initializer.start()
      await popup.sendMessage(new StartDownload({}, { sender: 'popup' }).toMessage())

      expect(servicesGiven).toEqual([{}])
    })

    test('registers every manager under its trigger\'s name, and makes the router listen, before it returns', async () => {
      const { background, router, popup, initializer } = anInitializer({ Downloads: { Start: StartManager }, Account: { Disconnect: DisconnectManager } })

      initializer.start()

      expect(background.listeners.size).toBe(1)
      expect(() => router.handle(StartDownload.definition.name, () => null)).toThrow(MessagingError)
      expect(() => router.handle(Disconnect.definition.name, () => null)).toThrow(MessagingError)
      const start = new StartDownload({}, { sender: 'popup' })
      const disconnect = new Disconnect({}, { sender: 'popup' })
      expect(await popup.sendMessage(start.toMessage())).toMatchObject({ name: DownloadStarted.definition.name, replyTo: start.eventId })
      expect(await popup.sendMessage(disconnect.toMessage())).toMatchObject({ name: Disconnected.definition.name, replyTo: disconnect.eventId })
    })

    test('registers the managers in nested namespaces too', async () => {
      const { popup, initializer } = anInitializer({ Downloads: { Lanes: { Start: StartManager } }, Account: { Disconnect: DisconnectManager } })

      initializer.start()

      const start = new StartDownload({}, { sender: 'popup' })
      expect(await popup.sendMessage(start.toMessage())).toMatchObject({ name: DownloadStarted.definition.name, replyTo: start.eventId })
    })

    test('leaves out the managers that run in the page, which no event triggers', async () => {
      const { router, popup, initializer } = anInitializer({ Configurations: { List: ListManager }, Downloads: { Start: StartManager } })

      initializer.start()

      const start = new StartDownload({}, { sender: 'popup' })
      expect(await popup.sendMessage(start.toMessage())).toMatchObject({ name: DownloadStarted.definition.name })
      expect(() => router.handle(StartDownload.definition.name, () => null)).toThrow(MessagingError)
    })

    test('raises a DeclarationError naming a manager whose declarations are wrong, and registers nothing', () => {
      const { background, initializer } = anInitializer({ Downloads: { Start: StartManager, Triggerless: TriggerlessManager } })

      expect(() => initializer.start()).toThrow(DeclarationError)
      expect(() => initializer.start()).toThrow(expect.objectContaining({ owner: 'TriggerlessManager' }))
      expect(background.listeners.size).toBe(0)
    })

    test('raises a DeclarationError when two managers have the same trigger, and registers nothing', () => {
      const { background, initializer } = anInitializer({ Downloads: { Start: StartManager }, Retries: { StartAgain: StartAgainManager } })

      expect(() => initializer.start()).toThrow(DeclarationError)
      expect(() => initializer.start()).toThrow(expect.objectContaining({ owner: 'StartAgainManager' }))
      expect(background.listeners.size).toBe(0)
    })
  })
})
