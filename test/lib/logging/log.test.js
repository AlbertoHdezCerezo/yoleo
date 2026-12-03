import { Log, LOG_LEVELS } from '../../../src/lib/logging/index.js'
import { loggingError } from '../../support/logging.js'

const AT = new Date('2026-12-03T10:15:02.120Z')
const REGISTERED_AT = new Date('2026-12-03T10:15:02.121Z')

const attributes = (overrides = {}) => ({
  level: 'warn',
  content: 'Root update conflict: another device wrote first (attempt 1, generation 412)',
  context: { area: 'cloud', operationId: 'op_7f2c' },
  at: AT,
  ...overrides
})

describe('LOG_LEVELS', () => {
  test('are debug, info, warn and error, frozen', () => {
    expect(LOG_LEVELS).toEqual(['debug', 'info', 'warn', 'error'])
    expect(Object.isFrozen(LOG_LEVELS)).toBe(true)
  })
})

describe('Log', () => {
  describe('constructor', () => {
    test('holds when it was logged, its level, its content as written and its context', () => {
      const log = new Log(attributes())

      expect(log.at).toEqual(AT)
      expect(log.level).toBe('warn')
      expect(log.content).toBe('Root update conflict: another device wrote first (attempt 1, generation 412)')
      expect(log.context).toEqual({ area: 'cloud', operationId: 'op_7f2c' })
      expect(log.registeredAt).toBeNull()
    })

    test('is logged now unless given a time', () => {
      const before = Date.now()
      const log = new Log({ level: 'info', content: 'Hello' })
      const after = Date.now()

      expect(log.at.getTime()).toBeGreaterThanOrEqual(before)
      expect(log.at.getTime()).toBeLessThanOrEqual(after)
    })

    test('has an empty context unless given one', () => {
      expect(new Log({ level: 'info', content: 'Hello' }).context).toEqual({})
    })

    test.each(LOG_LEVELS)('accepts the level %s', (level) => {
      expect(new Log(attributes({ level })).level).toBe(level)
    })

    test('is frozen, and so is its context', () => {
      const log = new Log(attributes())

      expect(Object.isFrozen(log)).toBe(true)
      expect(Object.isFrozen(log.context)).toBe(true)
    })

    test('keeps its own copy of the context and of the time given', () => {
      const context = { area: 'cloud' }
      const at = new Date(AT)
      const log = new Log(attributes({ context, at }))

      context.area = 'popup'
      at.setFullYear(2000)

      expect(log.context).toEqual({ area: 'cloud' })
      expect(log.at).toEqual(AT)
    })

    test('refuses an unknown level', () => {
      expect(() => new Log(attributes({ level: 'verbose' })))
        .toThrow(loggingError('level "verbose" is unknown; use debug, info, warn or error'))
    })

    test.each([
      ['missing', undefined],
      ['empty', '']
    ])('refuses a log without content (%s)', (_, content) => {
      expect(() => new Log(attributes({ content })))
        .toThrow(loggingError('a log needs its content as a non-empty string'))
    })
  })

  describe('#withRegisteredAt', () => {
    test('returns a frozen copy registered at the given time and leaves the log untouched', () => {
      const log = new Log(attributes())
      const registered = log.withRegisteredAt(REGISTERED_AT)

      expect(registered).toBeInstanceOf(Log)
      expect(registered).not.toBe(log)
      expect(Object.isFrozen(registered)).toBe(true)
      expect(registered.registeredAt).toEqual(REGISTERED_AT)
      expect(registered).toMatchObject({ at: AT, level: log.level, content: log.content, context: log.context })
      expect(log.registeredAt).toBeNull()
    })

    test('refuses a log already registered', () => {
      const registered = new Log(attributes()).withRegisteredAt(REGISTERED_AT)

      expect(() => registered.withRegisteredAt(new Date()))
        .toThrow(loggingError('this log was already registered at 2026-12-03T10:15:02.121Z'))
    })
  })
})
