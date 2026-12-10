import { AttemptLogStore } from '../../../src/app/downloads/attempt_log_store.js'
import { Logger, MemoryLogStore } from '../../../src/lib/logging/index.js'

/** Keeps every log it is asked to record. */
class FakeRecorder {
  recorded = []

  async recordLog (log) {
    this.recorded.push(log)
  }
}

describe('AttemptLogStore', () => {
  let store, recorder, logger

  beforeEach(() => {
    store = new MemoryLogStore()
    recorder = new FakeRecorder()
    logger = new Logger({ store: new AttemptLogStore({ store, recorder }), context: { context: 'background' } })
  })

  describe('#saveLogInStore', () => {
    test("keeps every log in the background's store, registered", () => {
      logger.info('started', { jobId: 'job-1' })
      logger.warn('no page open')

      expect(store.list()).toEqual([
        expect.objectContaining({ level: 'info', context: { context: 'background', jobId: 'job-1' }, registeredAt: expect.any(String) }),
        expect.objectContaining({ level: 'warn', context: { context: 'background' } })
      ])
    })

    test('has the recorder record only the lines a job wrote', () => {
      logger.info('started', { jobId: 'job-1', stage: 'fetch' })
      logger.warn('no page open')

      expect(recorder.recorded).toEqual([store.list()[0]])
    })
  })

  describe('#list', () => {
    test("lists the background's store", () => {
      logger.info('started', { jobId: 'job-1' })

      expect(new AttemptLogStore({ store, recorder }).list()).toEqual(store.list())
    })
  })
})
