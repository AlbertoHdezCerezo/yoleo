import { BaseEvent } from '../../../../src/lib/events/index.js'
import { BaseManager } from '../../../../src/lib/managers/index.js'

class StartDownload extends BaseEvent {
  static {
    this.named('test.dsl.startDownload')
  }
}

class DownloadStarted extends BaseEvent {
  static {
    this.named('test.dsl.downloadStarted')
  }
}

class NoAccount extends BaseEvent {
  static {
    this.named('test.dsl.noAccount')
    this.field('code', String)
  }
}

class NoAccountError extends Error {}

class StartManager extends BaseManager {
  static {
    this.triggeredBy(StartDownload)
    this.repliesWith(DownloadStarted)
    this.rescues(NoAccountError, NoAccount, () => ({ code: 'NO_ACCOUNT' }))
  }
}

describe('ManagerDefinitionDsl', () => {
  describe('.definition', () => {
    test('is kept per class', () => {
      expect(StartManager.definition).toBe(StartManager.definition)
      expect(StartManager.definition.owner).toBe(StartManager)
    })

    test("lets a subclass add to its parent's without changing it", () => {
      class StartAgainManager extends StartManager {
        static {
          this.repliesWith(NoAccount)
        }
      }

      expect(StartAgainManager.definition.trigger).toBe(StartDownload)
      expect(StartAgainManager.definition.replies).toEqual([DownloadStarted, NoAccount])
      expect(StartManager.definition.replies).toEqual([DownloadStarted])
    })
  })

  describe('.triggeredBy', () => {
    test('declares the trigger', () => {
      expect(StartManager.definition.trigger).toBe(StartDownload)
    })
  })

  describe('.repliesWith', () => {
    test('declares the replies', () => {
      expect(StartManager.definition.replies).toEqual([DownloadStarted])
    })
  })

  describe('.rescues', () => {
    test('declares a rescue and how its reply fields are built', () => {
      const error = new NoAccountError()
      const rescue = StartManager.definition.rescueFor(error)

      expect(rescue.Event).toBe(NoAccount)
      expect(rescue.fieldsFor(error)).toEqual({ code: 'NO_ACCOUNT' })
    })
  })
})
