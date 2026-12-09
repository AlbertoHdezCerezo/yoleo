import { jest } from '@jest/globals'
import { IDBFactory } from 'fake-indexeddb'

import { DeclarationError } from '../../../src/lib/declarations/index.js'
import { ArgumentError, BaseModel, PersistenceError } from '../../../src/lib/models/index.js'
import { Database, RecordNotFoundError, StorageError } from '../../../src/lib/storage/index.js'

class Download extends BaseModel {
  static {
    this.storedIn('downloads')
    this.attribute('link', String, { required: true })
    this.attribute('name', String, { required: true })
    this.attribute('status', String, { in: ['queued', 'running', 'succeeded'], default: 'queued' })
    this.attribute('attempts', Array)
  }
}

class Note extends BaseModel {
  static {
    this.attribute('text', String)
  }
}

const values = { link: 'https://example.com/a.pdf', name: 'a.pdf' }
const brokenRules = model => model.errors.map(({ field, rule }) => ({ field, rule }))

/** @returns {Promise<unknown>} what the promise rejected with */
async function rejectionOf (promise) {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error('expected the promise to reject')
}

/** @returns {Promise<void>} once the tasks already queued (IndexedDB's among them) have run */
const queuedTasksRun = () => new Promise(resolve => setImmediate(resolve))

describe('BaseModel', () => {
  let database
  let downloads

  beforeEach(async () => {
    database = await Database.open({ version: 1, stores: ['downloads'], indexedDB: new IDBFactory() })
    downloads = database.store('downloads')
    BaseModel.useDatabase(database)
  })

  async function savedDownload (overrides = {}) {
    const download = new Download({ ...values, ...overrides })
    await download.save()
    return download
  }

  describe('.storedIn', () => {
    test('gives the model an id attribute', () => {
      expect(Download.definition.declaresField('id')).toBe(true)
      expect(new Download(values).id).toBeNull()
    })

    test('refuses an id the model also declares by hand', () => {
      class Broken extends BaseModel {
        static {
          this.storedIn('downloads')
          this.attribute('id', String)
        }
      }

      expect(() => new Broken()).toThrow(DeclarationError)
    })

    test('refuses to read or write a model that declares no store', async () => {
      const note = new Note({ text: 'hello' })

      expect(await rejectionOf(note.save())).toBeInstanceOf(PersistenceError)
      expect(await rejectionOf(Note.find('n1'))).toBeInstanceOf(PersistenceError)
      expect(await rejectionOf(Note.search())).toBeInstanceOf(PersistenceError)
    })
  })

  describe('.useDatabase', () => {
    test('refuses to read or write before a database is set', async () => {
      BaseModel.useDatabase(null)

      expect(await rejectionOf(new Download(values).save())).toBeInstanceOf(PersistenceError)
      expect(await rejectionOf(Download.find('d1'))).toBeInstanceOf(PersistenceError)
      expect(await rejectionOf(Download.search())).toBeInstanceOf(PersistenceError)
    })

    test('reads and writes the database it was given', async () => {
      const download = await savedDownload()

      expect(await downloads.find(download.id)).toEqual({ ...values, id: download.id, status: 'queued', attempts: [] })
    })
    test('waits for a database still opening, in find, search, save and destroy', async () => {
      const stored = await savedDownload()
      const destroyed = await savedDownload({ name: 'b.pdf' })
      let finishOpening
      BaseModel.useDatabase(new Promise(resolve => { finishOpening = resolve }))
      const settled = jest.fn()

      const operations = [Download.find(stored.id), Download.search(), new Download(values).save(), destroyed.destroy()]
      operations.forEach(operation => operation.then(settled, settled))
      await queuedTasksRun()
      expect(settled).not.toHaveBeenCalled()

      finishOpening(database)
      const [found, searched, saved] = await Promise.all(operations)
      expect(found.id).toBe(stored.id)
      expect(searched.map(download => download.id).sort()).toEqual([stored.id, destroyed.id].sort())
      expect(saved).toBe(true)
      expect(await downloads.find(destroyed.id)).toBeNull()
    })

    test('rejects find, search, save and destroy with the StorageError of a database that could not open', async () => {
      const stored = await savedDownload()
      BaseModel.useDatabase(Promise.reject(new StorageError('Could not open the database fixture')))

      expect(await rejectionOf(Download.find(stored.id))).toBeInstanceOf(StorageError)
      expect(await rejectionOf(Download.search())).toBeInstanceOf(StorageError)
      expect(await rejectionOf(new Download(values).save())).toBeInstanceOf(StorageError)
      expect(await rejectionOf(stored.destroy())).toBeInstanceOf(StorageError)
    })
  })

  describe('#draft', () => {
    test('is true for a model built with new', () => {
      expect(new Download(values).draft).toBe(true)
    })

    test('is false once saved', async () => {
      expect((await savedDownload()).draft).toBe(false)
    })

    test('is false for a model read with find or search', async () => {
      const { id } = await savedDownload()

      expect((await Download.find(id)).draft).toBe(false)
      expect((await Download.search())[0].draft).toBe(false)
    })
  })

  describe('#save', () => {
    test('gives a valid draft an id and stores it', async () => {
      const download = new Download(values)

      expect(await download.save()).toBe(true)
      expect(download.id).toEqual(expect.any(String))
      expect(download.errors).toEqual([])
      expect(await downloads.find(download.id)).toEqual(download.toObject())
    })

    test('gives each draft its own id', async () => {
      const first = await savedDownload()
      const second = await savedDownload()

      expect(first.id).not.toBe(second.id)
    })

    test('writes nothing for an invalid model and lists every broken rule', async () => {
      const download = new Download({ link: '', status: 'paused' })

      expect(await download.save()).toBe(false)
      expect(brokenRules(download)).toEqual([
        { field: 'link', rule: 'required' },
        { field: 'name', rule: 'required' },
        { field: 'status', rule: 'in' }
      ])
      expect(download.draft).toBe(true)
      expect(download.id).toBeNull()
      expect(await downloads.all()).toEqual([])
    })

    test('writes nothing when an async rule of the model\'s own, one that reads the vault, is broken', async () => {
      class Bookmark extends BaseModel {
        static {
          this.storedIn('downloads')
          this.attribute('link', String)
          this.validates('linkIsUnique')
        }

        async linkIsUnique (errors) {
          const matching = await Bookmark.search({ link: this.link })
          if (matching.some(bookmark => bookmark.id !== this.id)) errors.add('link', 'linkIsUnique')
        }
      }
      const first = new Bookmark({ link: values.link })
      await first.save()
      const second = new Bookmark({ link: values.link })

      expect(await second.save()).toBe(false)
      expect(brokenRules(second)).toEqual([{ field: 'link', rule: 'linkIsUnique' }])
      expect(await downloads.all()).toHaveLength(1)
      expect(await first.save()).toBe(true)
    })

    test('empties errors once a later save succeeds', async () => {
      const download = new Download({ link: 'https://example.com/a.pdf' })
      await download.save()

      download.name = 'a.pdf'

      expect(await download.save()).toBe(true)
      expect(download.errors).toEqual([])
    })

    test('writes the changes of a stored model', async () => {
      const download = await savedDownload()
      download.status = 'running'
      download.attempts.push('first')

      expect(await download.save()).toBe(true)
      expect(await downloads.find(download.id)).toMatchObject({ status: 'running', attempts: ['first'] })
    })

    test('writes only the changed attributes, keeping another change saved in between', async () => {
      const { id } = await savedDownload()
      const pausedByTheUser = await Download.find(id)
      const runByThePipeline = await Download.find(id)

      pausedByTheUser.name = 'renamed.pdf'
      await pausedByTheUser.save()
      runByThePipeline.status = 'running'
      await runByThePipeline.save()

      expect(await downloads.find(id)).toMatchObject({ name: 'renamed.pdf', status: 'running' })
    })

    test('keeps a key of the record the model no longer declares', async () => {
      await downloads.put({ id: 'd1', ...values, status: 'queued', attempts: [], folder: 'Inbox' })
      const download = await Download.find('d1')

      download.status = 'running'
      await download.save()

      expect(await downloads.find('d1')).toMatchObject({ status: 'running', folder: 'Inbox' })
    })

    test('lets a vault error through', async () => {
      const download = await savedDownload()
      await downloads.delete(download.id)
      download.status = 'running'

      expect(await rejectionOf(download.save())).toBeInstanceOf(RecordNotFoundError)
    })
  })

  describe('.find', () => {
    test('returns the stored model, as an instance of its class', async () => {
      const download = await savedDownload({ status: 'running' })

      const found = await Download.find(download.id)

      expect(found).toBeInstanceOf(Download)
      expect(found.toObject()).toEqual(download.toObject())
    })

    test('refuses an id with no record', async () => {
      expect(await rejectionOf(Download.find('missing'))).toBeInstanceOf(RecordNotFoundError)
    })

    test('reads a record without the keys the model no longer declares', async () => {
      await downloads.put({ id: 'd1', ...values, status: 'queued', attempts: [], folder: 'Inbox' })

      const download = await Download.find('d1')

      expect(download.toObject()).not.toHaveProperty('folder')
      expect(download.link).toBe(values.link)
    })
  })

  describe('.search', () => {
    test('returns every stored model without conditions', async () => {
      const first = await savedDownload()
      const second = await savedDownload({ status: 'running' })

      const found = await Download.search()

      expect(found.every(download => download instanceof Download)).toBe(true)
      expect(found.map(download => download.id).sort()).toEqual([first.id, second.id].sort())
    })

    test('returns the models whose attribute equals the value', async () => {
      await savedDownload()
      const running = await savedDownload({ status: 'running' })

      expect((await Download.search({ status: 'running' })).map(download => download.id)).toEqual([running.id])
    })

    test('returns the models whose attributes equal every value', async () => {
      await savedDownload({ status: 'running' })
      await savedDownload({ name: 'b.pdf' })
      const both = await savedDownload({ name: 'b.pdf', status: 'running' })

      const found = await Download.search({ name: 'b.pdf', status: 'running' })

      expect(found.map(download => download.id)).toEqual([both.id])
    })

    test('refuses a key the model does not declare', async () => {
      expect(await rejectionOf(Download.search({ state: 'running' }))).toBeInstanceOf(ArgumentError)
    })
  })

  describe('#destroy', () => {
    test('deletes the record', async () => {
      const download = await savedDownload()

      await download.destroy()

      expect(await downloads.find(download.id)).toBeNull()
    })

    test('refuses to save the destroyed model again', async () => {
      const download = await savedDownload()
      await download.destroy()

      expect(await rejectionOf(download.save())).toBeInstanceOf(PersistenceError)
      expect(await downloads.all()).toEqual([])
    })
  })
})
