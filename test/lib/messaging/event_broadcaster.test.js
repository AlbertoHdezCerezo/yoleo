import { jest } from '@jest/globals'
import { BaseEvent } from '../../../src/lib/events/index.js'
import { Logger, MemoryLogStore } from '../../../src/lib/logging/index.js'
import { EventBroadcaster, MessagingError } from '../../../src/lib/messaging/index.js'
import { FakeBrowser } from '../../support/browser/fake_runtime.js'
import { levelsLogged } from '../../support/logging.js'

class DownloadChanged extends BaseEvent {
  static {
    this.named('test.broadcaster.downloadChanged')
    this.field('id', String, { required: true })
  }
}

// A broadcaster in the browser's background, and the store of its logs.
function aBroadcaster (browser) {
  const store = new MemoryLogStore()
  const broadcaster = new EventBroadcaster({ runtime: browser.background(), logger: new Logger({ store }) })
  return { broadcaster, store }
}

const changed = (context = {}) => new DownloadChanged({ id: 'd1' }, { sender: 'background', ...context })

describe('EventBroadcaster', () => {
  describe('#sender', () => {
    test('is the background', () => {
      expect(aBroadcaster(new FakeBrowser()).broadcaster.sender).toBe('background')
    })
  })

  describe('#publish', () => {
    test('sends the event to every open page', async () => {
      const browser = new FakeBrowser()
      const { broadcaster } = aBroadcaster(browser)
      const popupListener = jest.fn()
      const sidePanelListener = jest.fn()
      browser.page('popup/index.html').onMessage.addListener(popupListener)
      browser.page('side_panel/index.html').onMessage.addListener(sidePanelListener)
      const event = changed()

      await broadcaster.publish(event)

      expect(popupListener).toHaveBeenCalledWith(event.toMessage(), expect.anything(), expect.anything())
      expect(sidePanelListener).toHaveBeenCalledWith(event.toMessage(), expect.anything(), expect.anything())
    })

    test('resolves when no page is open, and logs it at debug level', async () => {
      const { broadcaster, store } = aBroadcaster(new FakeBrowser())

      await expect(broadcaster.publish(changed())).resolves.toBeUndefined()
      expect(levelsLogged(store)).toEqual(['debug'])
    })

    test.each([
      ['is not valid', new DownloadChanged({}, { sender: 'background' })],
      ['replies to another event', changed({ replyTo: 'e1' })]
    ])('raises a MessagingError for an event that %s, and sends nothing', async (_, event) => {
      const browser = new FakeBrowser()
      const { broadcaster } = aBroadcaster(browser)
      const listener = jest.fn()
      browser.page('popup/index.html').onMessage.addListener(listener)

      await expect(broadcaster.publish(event)).rejects.toThrow(MessagingError)
      expect(listener).not.toHaveBeenCalled()
    })
  })
})
