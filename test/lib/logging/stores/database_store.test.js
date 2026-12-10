import { IDBFactory } from 'fake-indexeddb'

import { BaseLogStore, DatabaseStore, Log, Logger } from '../../../../src/lib/logging/index.js'
import { BaseModel } from '../../../../src/lib/models/index.js'
import { Database } from '../../../../src/lib/storage/index.js'

// A model the logs belong to; the store reads only its store name and id.
class Attempt extends BaseModel {
  static {
    this.storedIn('attempts')
    this.attribute('number', Number)
  }
}

const PRIVATE = 'https://private-fixture.example/letter.pdf'

/** @returns {Promise<Attempt>} a saved attempt */
async function savedAttempt (number = 1) {
  const attempt = new Attempt({ number })
  await attempt.save()
  return attempt
}

const logAt = (at, content = 'fetch: started') => new Log({ level: 'info', content, context: { stage: 'fetch' }, at })

/** @returns {Promise<void>} once the tasks already queued (IndexedDB's among them) have run */
const queuedTasksRun = () => new Promise(resolve => setImmediate(resolve))

describe('DatabaseStore', () => {
  beforeEach(async () => {
    BaseModel.useDatabase(await Database.open({ version: 1, stores: ['attempts', 'logs'], indexedDB: new IDBFactory() }))
  })

  describe('constructor', () => {
    test('is a log store', () => {
      expect(new DatabaseStore()).toBeInstanceOf(BaseLogStore)
    })

    test('registers with the clock it is given', () => {
      const registeredAt = new Date('2026-12-10T10:00:00.000Z')
      const store = new DatabaseStore({ now: () => registeredAt })

      expect(store.add(logAt('2026-12-10T09:59:59.000Z')).registeredAt).toBe(registeredAt.toISOString())
    })
  })

  describe('#saveLogInStore', () => {
    test('saves the log as its loggable\'s, by its store and its id', async () => {
      const attempt = await savedAttempt()
      const store = new DatabaseStore({ loggable: attempt })

      new Logger({ store }).info('fetch: started', { stage: 'fetch' })
      await store.list()

      const [log] = await Log.search()
      expect(log).toMatchObject({ level: 'info', content: 'fetch: started', context: { stage: 'fetch' }, loggableType: 'attempts', loggableId: attempt.id })
      expect(log.registeredAt).not.toBeNull()
    })

    test('saves a log with no owner when it has no loggable', async () => {
      const store = new DatabaseStore()

      store.add(logAt('2026-12-10T10:00:00.000Z'))
      await store.list()

      expect(await Log.search()).toEqual([expect.objectContaining({ loggableType: null, loggableId: null })])
    })

    describe('when a log cannot be kept', () => {
      const originalConsoleError = console.error
      let reports

      beforeEach(() => {
        reports = []
        console.error = (...args) => reports.push(args)
      })

      afterEach(() => {
        console.error = originalConsoleError
      })

      test('reports a vault failure by its name, without the content, and does not throw', async () => {
        BaseModel.useDatabase(await Database.open({ version: 1, stores: ['attempts'], indexedDB: new IDBFactory() }))
        const logger = new Logger({ store: new DatabaseStore() })

        expect(() => logger.error(`could not read ${PRIVATE}`, { url: PRIVATE })).not.toThrow()
        await queuedTasksRun()

        expect(reports).toHaveLength(1)
        expect(reports[0].join(' ')).toContain('StorageError')
        expect(reports[0].join(' ')).not.toContain(PRIVATE)
      })

      test('reports a log the model refuses, without the content', async () => {
        const store = new DatabaseStore()

        store.add(new Log({ level: 'verbose', content: PRIVATE }))
        await store.list()

        expect(reports).toHaveLength(1)
        expect(reports[0].join(' ')).not.toContain(PRIVATE)
        expect(await Log.search()).toEqual([])
      })
    })
  })

  describe('#list', () => {
    test('gives its loggable\'s logs only, oldest first, once the saves under way are done', async () => {
      const attempt = await savedAttempt(1)
      const other = await savedAttempt(2)
      const store = new DatabaseStore({ loggable: attempt })
      const later = store.add(logAt('2026-12-10T10:00:02.000Z'))
      const earlier = store.add(logAt('2026-12-10T10:00:01.000Z'))
      new DatabaseStore({ loggable: other }).add(logAt('2026-12-10T10:00:00.000Z'))
      new DatabaseStore().add(logAt('2026-12-10T10:00:00.000Z'))

      const logs = await store.list()

      expect(logs.map(({ id }) => id)).toEqual([earlier.id, later.id])
    })

    test('gives the logs with no owner when it has no loggable', async () => {
      const attempt = await savedAttempt()
      new DatabaseStore({ loggable: attempt }).add(logAt('2026-12-10T10:00:00.000Z'))
      const store = new DatabaseStore()
      const ownerless = store.add(logAt('2026-12-10T10:00:01.000Z'))

      expect((await store.list()).map(({ id }) => id)).toEqual([ownerless.id])
    })
  })
})
