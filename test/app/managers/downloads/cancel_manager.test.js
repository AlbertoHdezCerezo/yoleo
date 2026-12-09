import { MockApplicationContext } from '../../../../src/app/context/mock/mock_application_context.js'
import { CancelDownloads } from '../../../../src/app/events/downloads/cancel_downloads.js'
import { DownloadsUpdated } from '../../../../src/app/events/downloads/downloads_updated.js'
import { CancelManager } from '../../../../src/app/managers/downloads/cancel_manager.js'
import { EventFailed, INTERNAL_REASON } from '../../../../src/lib/events/index.js'
import { Logger, MemoryLogStore } from '../../../../src/lib/logging/index.js'
import { EventBroadcaster } from '../../../../src/lib/messaging/index.js'
import { FakeBrowser } from '../../../support/browser/fake_runtime.js'

describe('CancelManager', () => {
  describe('.trigger', () => {
    test('sends a CancelDownloads from the page, and resolves with its DownloadsUpdated', async () => {
      const context = new MockApplicationContext({ sender: 'popup', replyDelayMs: 0 })
      const sent = []
      context.answer(CancelDownloads, event => {
        sent.push(event)
        return context.replyTo(event, DownloadsUpdated, { succeeded: ['download-fixture'], failed: [] })
      })

      const reply = await CancelManager.trigger(context, { ids: ['download-fixture'] })

      expect(sent.map(event => [event.constructor, event.sender])).toEqual([[CancelDownloads, 'popup']])
      expect(reply).toBeInstanceOf(DownloadsUpdated)
    })
  })

  describe('#handle', () => {
    test('replies EventFailed (INTERNAL) in the background: it has no run yet', async () => {
      const logger = new Logger({ store: new MemoryLogStore() })
      const broadcaster = new EventBroadcaster({ runtime: new FakeBrowser().background(), logger })
      const trigger = new CancelDownloads({ ids: ['download-fixture'] }, { sender: 'popup' })

      const reply = await new CancelManager({ broadcaster, logger }).handle(trigger.toMessage(), { sender: 'popup' })

      expect(reply).toBeInstanceOf(EventFailed)
      expect(reply.reason).toBe(INTERNAL_REASON)
      expect(reply.replyTo).toBe(trigger.eventId)
    })
  })
})
