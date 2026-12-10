import { BaseLogStore, Log, MemoryLogStore } from '../../../../src/lib/logging/index.js'

const newLog = (content) => new Log({ level: 'info', content })

const addLogs = (store, count) =>
  Array.from({ length: count }, (_, index) => store.add(newLog(`Log ${index + 1}`)))

describe('MemoryLogStore', () => {
  describe('constructor', () => {
    test('is a log store', () => {
      expect(new MemoryLogStore()).toBeInstanceOf(BaseLogStore)
    })

    test('keeps at most 1,000 logs unless given a limit', () => {
      expect(new MemoryLogStore().limit).toBe(1000)
      expect(new MemoryLogStore({ limit: 3 }).limit).toBe(3)
    })

    test('registers with the clock it is given', () => {
      const registeredAt = new Date('2026-12-03T10:15:02.121Z')
      const store = new MemoryLogStore({ now: () => registeredAt })

      expect(store.add(newLog('Hello')).registeredAt).toBe(registeredAt.toISOString())
    })
  })

  describe('#saveLogInStore', () => {
    test('keeps the logs in the order they were added', () => {
      const store = new MemoryLogStore()
      const logs = addLogs(store, 3)

      expect(store.list()).toEqual(logs)
    })

    test('drops the oldest logs when full', () => {
      const store = new MemoryLogStore({ limit: 3 })

      addLogs(store, 5)

      expect(store.list().map(log => log.content)).toEqual(['Log 3', 'Log 4', 'Log 5'])
    })

    test('keeps 1,000 logs by default, dropping the oldest', () => {
      const store = new MemoryLogStore()

      addLogs(store, 1001)

      const logs = store.list()
      expect(logs).toHaveLength(1000)
      expect(logs[0].content).toBe('Log 2')
      expect(logs.at(-1).content).toBe('Log 1001')
    })
  })

  describe('#list', () => {
    test('is empty at first', () => {
      expect(new MemoryLogStore().list()).toEqual([])
    })

    test('returns every registered log, oldest first', () => {
      const store = new MemoryLogStore()
      const [first, second] = addLogs(store, 2)

      expect(store.list()).toEqual([first, second])
      expect(store.list().every(log => log.registeredAt !== null)).toBe(true)
    })

    test('returns a copy, so changing the list does not change the store', () => {
      const store = new MemoryLogStore()
      addLogs(store, 1)

      store.list().pop()

      expect(store.list()).toHaveLength(1)
    })
  })
})
