import { BaseLogStore, Log } from '../../../../src/lib/logging/index.js'
import { loggingError } from '../../../support/logging.js'

const REGISTERED_AT = new Date('2026-12-03T10:15:02.121Z')

const notImplemented = (method) => loggingError(
  `EmptyLogStore does not implement ${method}; every log store implements saveLogInStore and list`
)

class ArrayLogStore extends BaseLogStore {
  logs = []
  saveLogInStore (log) { this.logs.push(log) }
  list () { return [...this.logs] }
}

class EmptyLogStore extends BaseLogStore {}

const newLog = () => new Log({ level: 'info', content: 'Hello', context: { area: 'cloud' } })

describe('BaseLogStore', () => {
  describe('constructor', () => {
    test('registers with the current time unless given a clock', () => {
      const store = new ArrayLogStore()
      const before = Date.now()
      const registered = store.add(newLog())
      const after = Date.now()

      expect(registered.registeredAt.getTime()).toBeGreaterThanOrEqual(before)
      expect(registered.registeredAt.getTime()).toBeLessThanOrEqual(after)
    })
  })

  describe('#add', () => {
    test("stamps registeredAt from the store's clock, keeps the registered log and returns it", () => {
      const store = new ArrayLogStore({ now: () => REGISTERED_AT })
      const log = newLog()

      const registered = store.add(log)

      expect(registered).toBeInstanceOf(Log)
      expect(registered.registeredAt).toEqual(REGISTERED_AT)
      expect(registered).toMatchObject({ at: log.at, level: log.level, content: log.content, context: log.context })
      expect(store.list()[0]).toBe(registered)
    })

    test('refuses a log registered twice and keeps nothing more', () => {
      const store = new ArrayLogStore({ now: () => REGISTERED_AT })
      const registered = store.add(newLog())

      expect(() => store.add(registered))
        .toThrow(loggingError('this log was already registered at 2026-12-03T10:15:02.121Z'))
      expect(store.list()).toEqual([registered])
    })

    test('fails when the store does not implement saveLogInStore', () => {
      expect(() => new EmptyLogStore().add(newLog())).toThrow(notImplemented('saveLogInStore(log)'))
    })
  })

  describe('#saveLogInStore', () => {
    test('fails until a store implements it', () => {
      expect(() => new EmptyLogStore().saveLogInStore(newLog())).toThrow(notImplemented('saveLogInStore(log)'))
    })
  })

  describe('#list', () => {
    test('fails until a store implements it', () => {
      expect(() => new EmptyLogStore().list()).toThrow(notImplemented('list()'))
    })
  })
})
