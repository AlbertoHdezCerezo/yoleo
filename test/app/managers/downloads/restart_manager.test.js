import { MockApplicationContext } from '../../../../src/app/context/mock/mock_application_context.js'
import { RestartDownloads } from '../../../../src/app/events/downloads/restart_downloads.js'
import { DownloadsUpdated } from '../../../../src/app/events/downloads/downloads_updated.js'
import { RestartManager } from '../../../../src/app/managers/downloads/restart_manager.js'
import { EventFailed, INTERNAL_REASON } from '../../../../src/lib/events/index.js'
import { Logger, MemoryLogStore } from '../../../../src/lib/logging/index.js'
import { EventBroadcaster } from '../../../../src/lib/messaging/index.js'
import { FakeBrowser } from '../../../support/browser/fake_runtime.js'

describe('RestartManager', () => {
  describe('.trigger', () => {
    test('sends a RestartDownloads from the page, and resolves with its DownloadsUpdated', async () => {
      const context = new MockApplicationContext({ sender: 'popup', replyDelayMs: 0 })
      const sent = []
      context.answer(RestartDownloads, event => {
        sent.push(event)
        return context.replyTo(event, DownloadsUpdated, { succeeded: ['download-fixture'], failed: [] })
      })

      const reply = await RestartManager.trigger(context, { ids: ['download-fixture'] })

      expect(sent.map(event => [event.constructor, event.sender])).toEqual([[RestartDownloads, 'popup']])
      expect(reply).toBeInstanceOf(DownloadsUpdated)
    })
  })

  describe('#handle', () => {
    test('replies EventFailed (INTERNAL) in the background: it has no run yet', async () => {
      const logger = new Logger({ store: new MemoryLogStore() })
      const broadcaster = new EventBroadcaster({ runtime: new FakeBrowser().background(), logger })
      const trigger = new RestartDownloads({ ids: ['download-fixture'] }, { sender: 'popup' })

      const reply = await new RestartManager({ broadcaster, logger }).handle(trigger.toMessage(), { sender: 'popup' })

      expect(reply).toBeInstanceOf(EventFailed)
      expect(reply.reason).toBe(INTERNAL_REASON)
      expect(reply.replyTo).toBe(trigger.eventId)
    })
  })
})
