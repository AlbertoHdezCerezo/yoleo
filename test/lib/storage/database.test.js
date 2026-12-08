import { IDBFactory } from 'fake-indexeddb'

import { Database, StorageError, Store } from '../../../src/lib/storage/index.js'

/**
 * Wraps a factory so a test can close every connection it opened, as the
 * background stopping does.
 */
class StoppableIndexedDB {
  #indexedDB
  #requests = []

  constructor (indexedDB) {
    this.#indexedDB = indexedDB
  }

  open (name, version) {
    const request = this.#indexedDB.open(name, version)
    this.#requests.push(request)
    return request
  }

  stop () {
    this.#requests.forEach((request) => request.result.close())
  }
}

describe('Database', () => {
  let indexedDB

  beforeEach(() => {
    indexedDB = new IDBFactory()
  })

  describe('.open', () => {
    test('creates the declared stores, each keeping records by id', async () => {
      const database = await Database.open({ version: 1, stores: ['accounts', 'downloads'], indexedDB })

      await database.store('accounts').put({ id: 'a1', email: 'reader@example.com' })
      await database.store('downloads').put({ id: 'd1', status: 'queued' })

      expect(await database.store('accounts').find('a1')).toEqual({ id: 'a1', email: 'reader@example.com' })
      expect(await database.store('downloads').find('d1')).toEqual({ id: 'd1', status: 'queued' })
    })

    test('opens the yoleo database by default', async () => {
      await Database.open({ version: 1, stores: ['downloads'], indexedDB })

      const names = (await indexedDB.databases()).map((database) => database.name)
      expect(names).toEqual(['yoleo'])
    })

    test('adds a newly declared store at a higher version and keeps the records of the old ones', async () => {
      const stoppable = new StoppableIndexedDB(indexedDB)
      const before = await Database.open({ version: 1, stores: ['downloads'], indexedDB: stoppable })
      await before.store('downloads').put({ id: 'd1', status: 'done' })
      stoppable.stop()

      const after = await Database.open({ version: 2, stores: ['downloads', 'notices'], indexedDB })
      await after.store('notices').put({ id: 'n1', kind: 'update' })

      expect(await after.store('downloads').all()).toEqual([{ id: 'd1', status: 'done' }])
      expect(await after.store('notices').all()).toEqual([{ id: 'n1', kind: 'update' }])
    })

    test('rejects with StorageError when another connection blocks the upgrade, and leaves the database as it was', async () => {
      const stoppable = new StoppableIndexedDB(indexedDB)
      await Database.open({ version: 1, stores: ['downloads'], indexedDB: stoppable })

      await expect(Database.open({ version: 2, stores: ['downloads', 'notices'], indexedDB }))
        .rejects.toBeInstanceOf(StorageError)
      stoppable.stop()

      // Opens run in order, so this one sees what the blocked one did once let through.
      await expect(Database.open({ version: 1, stores: ['downloads'], indexedDB }))
        .resolves.toBeInstanceOf(Database)
    })

    test('rejects with StorageError when the browser refuses to open it', async () => {
      await Database.open({ version: 2, stores: ['downloads'], indexedDB })

      // Opening at a version lower than the one on disk is refused (VersionError).
      await expect(Database.open({ version: 1, stores: ['downloads'], indexedDB }))
        .rejects.toBeInstanceOf(StorageError)
    })
  })

  describe('#store', () => {
    test('returns the declared store', async () => {
      const database = await Database.open({ version: 1, stores: ['downloads'], indexedDB })

      expect(database.store('downloads')).toBeInstanceOf(Store)
    })

    test('throws StorageError for a store that was not declared', async () => {
      const database = await Database.open({ version: 1, stores: ['downloads'], indexedDB })

      expect(() => database.store('nope')).toThrow(StorageError)
    })
  })

  describe('#delete', () => {
    test('deletes the database with its records', async () => {
      const database = await Database.open({ name: 'vault', version: 1, stores: ['downloads'], indexedDB })
      await database.store('downloads').put({ id: 'd1', status: 'queued' })

      await database.delete()

      const reopened = await Database.open({ name: 'vault', version: 1, stores: ['downloads'], indexedDB })
      expect(await reopened.store('downloads').all()).toEqual([])
    })

    test('throws StorageError while another tab holds it open', async () => {
      const stoppable = new StoppableIndexedDB(indexedDB)
      await Database.open({ name: 'vault', version: 1, stores: ['downloads'], indexedDB: stoppable })
      const database = await Database.open({ name: 'vault', version: 1, stores: ['downloads'], indexedDB })

      await expect(database.delete()).rejects.toThrow(StorageError)
      // The browser deletes it once the other tab closes it: let it, so Jest has nothing left waiting
      stoppable.stop()
    })
  })
})
