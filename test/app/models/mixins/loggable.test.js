import { jest } from '@jest/globals'
import { IDBFactory } from 'fake-indexeddb'

import { MockApplicationContext } from '../../../../src/app/context/mock/mock_application_context.js'
import { Account } from '../../../../src/app/models/account.js'
import { Attempt } from '../../../../src/app/models/attempt.js'
import { Download } from '../../../../src/app/models/download.js'
import { Loggable } from '../../../../src/app/models/mixins/loggable.js'
import { DeclarationError, include } from '../../../../src/lib/declarations/index.js'
import { DatabaseStore, Log, Logger } from '../../../../src/lib/logging/index.js'
import { BaseModel, PersistenceError } from '../../../../src/lib/models/index.js'
import { Database } from '../../../../src/lib/storage/index.js'

const LINK = 'https://example.com/papers/attention.pdf'

/** @returns {Promise<Attempt>} the first attempt of a new download, queued */
async function startedAttempt () {
  const download = await Download.start({ link: LINK, name: 'Attention' })
  return download.latestAttempt()
}

/** @returns {Promise<Attempt>} an attempt that is finished, so its download may be removed */
async function finishedAttempt () {
  const attempt = await startedAttempt()
  attempt.state = 'cancelled'
  await attempt.save()
  return attempt
}

/** @returns {Promise<Log[]>} what the logger wrote, once it is saved */
async function written (logger) {
  return logger.store.list()
}

// Loggable, as Attempt includes it.
describe('Loggable', () => {
  beforeEach(async () => {
    const stores = ['downloads', 'attempts', 'accounts', 'downloadConfigurations', 'logs']
    BaseModel.useDatabase(await Database.open({ version: 1, stores, indexedDB: new IDBFactory() }))
    // Downloads and attempts publish their events as they are saved.
    BaseModel.usePublisher(new MockApplicationContext({ sender: 'background' }))
    await Account.connect({ cloudAccountId: 'auth0|reader-fixture' })
  })

  describe('.included', () => {
    test('refuses a model that does not implement loggerContext()', () => {
      const declare = () => class Note extends BaseModel {
        static {
          this.storedIn('notes')
          include(this, Loggable)
        }
      }

      expect(declare).toThrow(DeclarationError)
    })

    test('gives the model its logs, which logger() writes, oldest first', async () => {
      const attempt = await startedAttempt()
      const logger = attempt.logger()
      // A clock of its own, so the two logs are a millisecond apart; IndexedDB's tasks stay real.
      jest.useFakeTimers({ now: new Date('2026-12-10T10:00:00.000Z'), doNotFake: ['setImmediate', 'setTimeout', 'queueMicrotask', 'nextTick'] })

      logger.info('fetch: started', { stage: 'fetch' })
      jest.setSystemTime(new Date('2026-12-10T10:00:00.001Z'))
      logger.warn('fetch: retrying', { stage: 'fetch', retries: 1 })
      jest.useRealTimers()
      await written(logger)

      const logs = await attempt.logs()
      expect(logs.map(({ level, content, context }) => ({ level, content, context }))).toEqual([
        { level: 'info', content: 'fetch: started', context: { attempt: 1, stage: 'fetch' } },
        { level: 'warn', content: 'fetch: retrying', context: { attempt: 1, stage: 'fetch', retries: 1 } }
      ])
      logs.forEach(log => expect(log).toBeInstanceOf(Log))
    })

    test('gives none of another model\'s logs', async () => {
      const attempt = await startedAttempt()
      const other = await startedAttempt()
      const logger = other.logger()

      logger.info('fetch: started')
      await written(logger)

      expect(await attempt.logs()).toEqual([])
    })

    test('removes its logs with it, and no other\'s', async () => {
      const attempt = await finishedAttempt()
      const other = await startedAttempt()
      const logger = attempt.logger()
      const otherLogger = other.logger()
      logger.info('fetch: started')
      otherLogger.info('fetch: started')
      await written(logger)
      await written(otherLogger)
      const download = await Download.find(attempt.downloadId)

      await download.destroy()

      expect((await Log.search()).map(({ loggableId }) => loggableId)).toEqual([other.id])
    })
  })

  describe('#logger', () => {
    test('is a Logger on a DatabaseStore, with the model\'s loggerContext()', async () => {
      const attempt = await startedAttempt()

      const logger = attempt.logger()

      expect(logger).toBeInstanceOf(Logger)
      expect(logger.store).toBeInstanceOf(DatabaseStore)
      expect(logger.context).toEqual({ attempt: 1 })
    })

    test('is the same logger each time', async () => {
      const attempt = await startedAttempt()

      expect(attempt.logger()).toBe(attempt.logger())
    })

    test('refuses a model that is not saved', () => {
      expect(() => new Attempt({ downloadId: 'download-1', number: 1 }).logger()).toThrow(PersistenceError)
    })
  })
})
