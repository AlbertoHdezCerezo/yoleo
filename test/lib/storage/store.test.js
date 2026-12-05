import { IDBFactory } from 'fake-indexeddb'

import {
  Database,
  RecordNotFoundError,
  StorageError,
  StorageFullError,
  Store
} from '../../../src/lib/storage/index.js'

const LINK = 'https://example.com/private-notes.pdf'

/**
 * A connection whose every transaction aborts with the browser's
 * `QuotaExceededError`, as a full disk makes it do once a write is sent.
 */
function fullDiskConnection () {
  return {
    transaction () {
      const transaction = {
        error: null,
        objectStore: () => ({
          put () {
            setTimeout(() => {
              transaction.error = new DOMException('The quota has been exceeded.', 'QuotaExceededError')
              transaction.onabort()
            })
            return {}
          }
        })
      }
      return transaction
    }
  }
}

/** @returns {Promise<unknown>} what the promise rejected with */
async function rejectionOf (promise) {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error('expected the promise to reject')
}

describe('Store', () => {
  let downloads

  beforeEach(async () => {
    const database = await Database.open({ version: 1, stores: ['downloads'], indexedDB: new IDBFactory() })
    downloads = database.store('downloads')
  })

  describe('#find', () => {
    test('returns the record that was put', async () => {
      await downloads.put({ id: 'd1', link: LINK, status: 'queued' })

      expect(await downloads.find('d1')).toEqual({ id: 'd1', link: LINK, status: 'queued' })
    })

    test('returns null when there is no record with that id', async () => {
      expect(await downloads.find('missing')).toBeNull()
    })
  })

  describe('#all', () => {
    test('returns every record, in id order', async () => {
      await downloads.put({ id: 'd2', status: 'done' })
      await downloads.put({ id: 'd3', status: 'failed' })
      await downloads.put({ id: 'd1', status: 'queued' })

      expect((await downloads.all()).map((download) => download.id)).toEqual(['d1', 'd2', 'd3'])
    })

    test('returns no records from an empty store', async () => {
      expect(await downloads.all()).toEqual([])
    })
  })

  describe('#put', () => {
    test('returns the record', async () => {
      const record = { id: 'd1', status: 'queued' }

      expect(await downloads.put(record)).toBe(record)
    })

    test('replaces the record with the same id', async () => {
      await downloads.put({ id: 'd1', status: 'queued' })
      await downloads.put({ id: 'd1', status: 'done' })

      expect(await downloads.all()).toEqual([{ id: 'd1', status: 'done' }])
    })

    test.each([
      ['no id', { link: LINK }],
      ['an empty id', { id: '', link: LINK }]
    ])('rejects with StorageError for a record with %s, and writes nothing', async (_, record) => {
      await expect(downloads.put(record)).rejects.toBeInstanceOf(StorageError)
      expect(await downloads.all()).toEqual([])
    })

    test('rejects with StorageError, without the record\'s contents, when the browser cannot clone it', async () => {
      const error = await rejectionOf(downloads.put({ id: 'd1', link: LINK, open: () => LINK }))

      expect(error).toBeInstanceOf(StorageError)
      expect(error.message).not.toContain(LINK)
    })

    test('rejects with StorageFullError when the browser has no room left', async () => {
      const full = new Store({ connection: fullDiskConnection(), name: 'downloads' })

      await expect(full.put({ id: 'd1', link: LINK })).rejects.toBeInstanceOf(StorageFullError)
    })
  })

  describe('#update', () => {
    test('writes the changed record and returns it', async () => {
      await downloads.put({ id: 'd1', link: LINK, status: 'queued' })

      const changed = await downloads.update('d1', (download) => ({ ...download, status: 'running' }))

      expect(changed).toEqual({ id: 'd1', link: LINK, status: 'running' })
      expect(await downloads.find('d1')).toEqual(changed)
    })

    test('rejects with StorageError when the browser refuses the id', async () => {
      await expect(downloads.update(null, (download) => download))
        .rejects.toBeInstanceOf(StorageError)
    })

    test('rejects with RecordNotFoundError when there is no record with that id', async () => {
      await expect(downloads.update('missing', (download) => download))
        .rejects.toBeInstanceOf(RecordNotFoundError)
    })

    test('rejects with StorageError, without the record\'s contents, when the change changes the id, and writes nothing', async () => {
      await downloads.put({ id: 'd1', link: LINK, status: 'queued' })

      const error = await rejectionOf(downloads.update('d1', (download) => ({ ...download, id: 'd2', status: 'running' })))

      expect(error).toBeInstanceOf(StorageError)
      expect(error.message).not.toContain(LINK)
      expect(await downloads.all()).toEqual([{ id: 'd1', link: LINK, status: 'queued' }])
    })

    test('rejects with the change\'s own error, and writes nothing', async () => {
      const failure = new Error('the change failed')
      await downloads.put({ id: 'd1', status: 'queued' })

      await expect(downloads.update('d1', () => { throw failure })).rejects.toBe(failure)
      expect(await downloads.find('d1')).toEqual({ id: 'd1', status: 'queued' })
    })

    test('applies two updates started together, the second seeing the first\'s change', async () => {
      await downloads.put({ id: 'd1', attempts: [] })

      await Promise.all([
        downloads.update('d1', (download) => ({ ...download, attempts: [...download.attempts, 'first'] })),
        downloads.update('d1', (download) => ({ ...download, attempts: [...download.attempts, 'second'] }))
      ])

      expect(await downloads.find('d1')).toEqual({ id: 'd1', attempts: ['first', 'second'] })
    })
  })

  describe('#delete', () => {
    test('deletes the record', async () => {
      await downloads.put({ id: 'd1', status: 'done' })
      await downloads.put({ id: 'd2', status: 'done' })

      await downloads.delete('d1')

      expect(await downloads.all()).toEqual([{ id: 'd2', status: 'done' }])
    })

    test('does nothing when there is no record with that id', async () => {
      await downloads.put({ id: 'd1', status: 'done' })

      await downloads.delete('missing')

      expect(await downloads.all()).toEqual([{ id: 'd1', status: 'done' }])
    })
  })
})
