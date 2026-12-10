import {
  BaseLogStore,
  Log,
  LOG_LEVELS,
  Logger,
  LoggingError,
  MemoryLogStore
} from '../../../src/lib/logging/index.js'

class FailingLogStore extends BaseLogStore {
  saveLogInStore () { throw new Error('the disk is full') }
  list () { return [] }
}

describe('Logger', () => {
  let store

  beforeEach(() => {
    store = new MemoryLogStore()
  })

  describe('constructor', () => {
    test('keeps the store and its own context', () => {
      const logger = new Logger({ store, context: { area: 'cloud' } })

      expect(logger.store).toBe(store)
      expect(logger.context).toEqual({ area: 'cloud' })
    })
  })

  describe.each(LOG_LEVELS)('#%s', (level) => {
    test(`writes a registered ${level} log into its store`, () => {
      new Logger({ store })[level]('Root updated to generation 414 after 2 attempts')

      const logs = store.list()
      expect(logs).toHaveLength(1)
      expect(logs[0]).toBeInstanceOf(Log)
      expect(logs[0].level).toBe(level)
      expect(logs[0].content).toBe('Root updated to generation 414 after 2 attempts')
      expect(logs[0].context).toEqual({})
      expect(logs[0].registeredAt).not.toBeNull()
    })

    test("adds the logger's context to the log", () => {
      new Logger({ store, context: { area: 'cloud' } })[level]('Hello')

      expect(store.list()[0].context).toEqual({ area: 'cloud' })
    })

    test("merges the call's context with the logger's", () => {
      new Logger({ store, context: { area: 'cloud' } })[level]('Root updated', { operationId: 'op_7f2c' })

      expect(store.list()[0].context).toEqual({ area: 'cloud', operationId: 'op_7f2c' })
    })

    test("lets the call's context win over the logger's for the same key", () => {
      new Logger({ store, context: { area: 'cloud', attempt: 1 } })[level]('Retrying', { attempt: 2 })

      expect(store.list()[0].context).toEqual({ area: 'cloud', attempt: 2 })
    })

    test.each([
      ['missing', undefined],
      ['empty', '']
    ])('refuses a log without content (%s), and keeps nothing', (_, content) => {
      expect(() => new Logger({ store })[level](content)).toThrow(LoggingError)
      expect(store.list()).toEqual([])
    })

    test("leaves the logger's own context unchanged", () => {
      const logger = new Logger({ store, context: { area: 'cloud' } })

      logger[level]('Retrying', { attempt: 2 })

      expect(logger.context).toEqual({ area: 'cloud' })
    })

    describe('when the store fails to add the log', () => {
      const originalConsoleError = console.error
      let reports

      beforeEach(() => {
        reports = []
        console.error = (...args) => reports.push(args)
      })

      afterEach(() => {
        console.error = originalConsoleError
      })

      test('does not throw and reports it with console.error, without the content', () => {
        const logger = new Logger({ store: new FailingLogStore() })

        expect(() => logger[level]('Private text')).not.toThrow()

        expect(reports).toHaveLength(1)
        const [message, error] = reports[0]
        expect(error.message).toBe('the disk is full')
        expect(message).not.toContain('Private text')
      })

      test('carries on, reporting each failure', () => {
        const logger = new Logger({ store: new FailingLogStore() })

        logger[level]('First')
        logger[level]('Second')

        expect(reports).toHaveLength(2)
      })
    })
  })
})
