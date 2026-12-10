import { BaseLogStore, Log, LoggingError } from '../../../../src/lib/logging/index.js'

const REGISTERED_AT = new Date('2026-12-03T10:15:02.121Z')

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

      expect(Date.parse(registered.registeredAt)).toBeGreaterThanOrEqual(before)
      expect(Date.parse(registered.registeredAt)).toBeLessThanOrEqual(after)
    })
  })

  describe('#add', () => {
    test("stamps the log's registeredAt from the store's clock, keeps it and returns it", () => {
      const store = new ArrayLogStore({ now: () => REGISTERED_AT })
      const log = newLog()

      const registered = store.add(log)

      expect(registered).toBe(log)
      expect(log.registeredAt).toBe(REGISTERED_AT.toISOString())
      expect(store.list()).toEqual([log])
    })

    test('refuses a log registered twice and keeps nothing more', () => {
      const store = new ArrayLogStore({ now: () => REGISTERED_AT })
      const registered = store.add(newLog())

      expect(() => store.add(registered)).toThrow(LoggingError)
      expect(store.list()).toEqual([registered])
    })

    test('fails when the store does not implement saveLogInStore', () => {
      expect(() => new EmptyLogStore().add(newLog())).toThrow(LoggingError)
    })
  })

  describe('#saveLogInStore', () => {
    test('fails until a store implements it', () => {
      expect(() => new EmptyLogStore().saveLogInStore(newLog())).toThrow(LoggingError)
    })
  })

  describe('#list', () => {
    test('fails until a store implements it', () => {
      expect(() => new EmptyLogStore().list()).toThrow(LoggingError)
    })
  })
})
