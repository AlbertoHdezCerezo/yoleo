import { Log, LoggingError, LOG_LEVELS } from '../../../src/lib/logging/index.js'
import { BaseModel } from '../../../src/lib/models/index.js'

const AT = '2026-12-03T10:15:02.120Z'
const REGISTERED_AT = new Date('2026-12-03T10:15:02.121Z')

const attributes = (overrides = {}) => ({
  level: 'warn',
  content: 'Root update conflict: another device wrote first (attempt 1, generation 412)',
  context: { area: 'cloud', operationId: 'op_7f2c' },
  at: AT,
  ...overrides
})

const brokenRules = log => log.errors.map(({ field, rule }) => ({ field, rule }))

describe('LOG_LEVELS', () => {
  test('are debug, info, warn and error, frozen', () => {
    expect(LOG_LEVELS).toEqual(['debug', 'info', 'warn', 'error'])
    expect(Object.isFrozen(LOG_LEVELS)).toBe(true)
  })
})

describe('Log', () => {
  describe('constructor', () => {
    test('is a model kept in the logs store', () => {
      expect(new Log(attributes())).toBeInstanceOf(BaseModel)
      expect(Log.definition.storeName).toBe('logs')
    })

    test('holds when it was logged, its level, its content as written and its context, with no owner', () => {
      const log = new Log(attributes())

      expect(log).toMatchObject({
        at: AT,
        level: 'warn',
        content: 'Root update conflict: another device wrote first (attempt 1, generation 412)',
        context: { area: 'cloud', operationId: 'op_7f2c' },
        registeredAt: null,
        loggableType: null,
        loggableId: null
      })
    })

    test('is logged now unless given a time, as ISO 8601', () => {
      const before = Date.now()
      const { at } = new Log({ level: 'info', content: 'Hello' })
      const after = Date.now()

      expect(new Date(at).toISOString()).toBe(at)
      expect(Date.parse(at)).toBeGreaterThanOrEqual(before)
      expect(Date.parse(at)).toBeLessThanOrEqual(after)
    })

    test('has an empty context unless given one', () => {
      expect(new Log({ level: 'info', content: 'Hello' }).context).toEqual({})
    })

    test('is built without a database', () => {
      BaseModel.useDatabase(null)

      expect(() => new Log(attributes())).not.toThrow()
    })

    test.each(LOG_LEVELS)('accepts the level %s', async (level) => {
      const log = new Log(attributes({ level }))

      expect(await log.validate()).toBe(true)
    })

    test('refuses an unknown level', async () => {
      const log = new Log(attributes({ level: 'verbose' }))

      expect(await log.validate()).toBe(false)
      expect(brokenRules(log)).toEqual([{ field: 'level', rule: 'in' }])
    })

    test.each([
      ['content', { content: '' }],
      ['at', { at: null }]
    ])('requires its %s', async (field, overrides) => {
      const log = new Log(attributes(overrides))

      expect(await log.validate()).toBe(false)
      expect(brokenRules(log)).toEqual([{ field, rule: 'required' }])
    })
  })

  describe('#register', () => {
    test('stamps when a store registered it, as ISO 8601', () => {
      const log = new Log(attributes())

      log.register(REGISTERED_AT)

      expect(log.registeredAt).toBe(REGISTERED_AT.toISOString())
    })

    test('refuses a log already registered, and keeps the first time', () => {
      const log = new Log(attributes())
      log.register(REGISTERED_AT)

      expect(() => log.register(new Date())).toThrow(LoggingError)
      expect(log.registeredAt).toBe(REGISTERED_AT.toISOString())
    })
  })
})
