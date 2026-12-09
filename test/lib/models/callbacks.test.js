import { IDBFactory } from 'fake-indexeddb'

import { DeclarationError } from '../../../src/lib/declarations/index.js'
import { BaseModel, PersistenceError } from '../../../src/lib/models/index.js'
import { Database } from '../../../src/lib/storage/index.js'

// Every callback a model can declare, each writing down when it ran; the model is
// whatever was written in the vault when a callback ran.
class Download extends BaseModel {
  static {
    this.storedIn('downloads')
    this.attribute('name', String, { required: true })
    this.attribute('status', String, { default: 'queued' })
    this.attribute('updatedAt', String)
    this.beforeSave('stampUpdatedAt')
    this.afterSave('recordAfterSave')
    this.beforeCreate('recordBeforeCreate')
    this.afterCreate('recordAfterCreate')
    this.beforeUpdate('recordBeforeUpdate')
    this.afterUpdate('recordAfterUpdate')
    this.beforeDestroy('recordBeforeDestroy')
    this.afterDestroy('recordAfterDestroy')
  }

  calls = []

  async stampUpdatedAt () {
    await Promise.resolve()
    this.updatedAt = '2026-12-09T10:00:00.000Z'
    this.calls.push('beforeSave')
  }

  recordAfterSave () { this.calls.push('afterSave') }
  recordBeforeCreate () { this.calls.push('beforeCreate') }
  recordAfterCreate () { this.calls.push('afterCreate') }
  recordBeforeUpdate () { this.calls.push('beforeUpdate') }
  recordAfterUpdate () { this.calls.push('afterUpdate') }
  recordBeforeDestroy () { this.calls.push('beforeDestroy') }
  recordAfterDestroy () { this.calls.push('afterDestroy') }
}

// Publishes an event at each moment, between two callbacks of its own.
class Document extends BaseModel {
  static {
    this.storedIn('documents')
    this.attribute('name', String, { required: true })
    this.attribute('pages', Number)
    this.afterCreate('recordFirst')
    this.publishes('DocumentCreated', { after: 'create' })
    this.afterCreate('recordLast')
    this.publishes('DocumentUpdated', { after: 'update', fields: ['pages'] })
    this.publishes('DocumentDestroyed', { after: 'destroy' })
  }

  calls = []

  recordFirst () { this.calls.push('first') }
  recordLast () { this.calls.push('last') }
}

// What BaseModel.usePublisher takes: it keeps what it is given to publish.
class RecordingPublisher {
  sender = 'background'
  published = []

  publish (event) {
    this.published.push(event)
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

describe('BaseModel', () => {
  let database
  let publisher

  beforeEach(async () => {
    database = await Database.open({ version: 1, stores: ['downloads', 'documents'], indexedDB: new IDBFactory() })
    BaseModel.useDatabase(database)
    publisher = new RecordingPublisher()
    BaseModel.usePublisher(publisher)
  })

  afterEach(() => {
    BaseModel.useDatabase(null)
    BaseModel.usePublisher(null)
  })

  const publishedNames = () => publisher.published.map(event => event.constructor.definition.name)

  describe('.fromRecord', () => {
    test('builds the model as stored, not a draft', () => {
      const download = Download.fromRecord({ id: 'd1', name: 'a.pdf' })

      expect(download).toBeInstanceOf(Download)
      expect(download.draft).toBe(false)
      expect(download.name).toBe('a.pdf')
    })

    test('writes only what changed since, when saved', async () => {
      await database.store('documents').put({ id: 'd1', name: 'Dune', pages: 400 })
      const partial = Document.fromRecord({ id: 'd1', name: 'Dune' })
      partial.name = 'Dune Messiah'

      await partial.save()

      expect(await database.store('documents').find('d1')).toEqual({ id: 'd1', name: 'Dune Messiah', pages: 400 })
    })
  })

  describe('.Events', () => {
    test('is each event the model publishes, by name', () => {
      expect(Object.keys(Document.Events)).toEqual(['DocumentCreated', 'DocumentUpdated', 'DocumentDestroyed'])
    })

    test('is empty for a model that publishes none', () => {
      expect(Download.Events).toEqual({})
    })

    test('raises a DeclarationError when the model\'s declarations are wrong', () => {
      class Broken extends BaseModel {
        static {
          this.storedIn('downloads')
          this.publishes('BrokenSaved', { after: 'save' })
        }
      }

      expect(() => Broken.Events).toThrow(DeclarationError)
    })
  })

  describe('.usePublisher', () => {
    test('publishes the models\' events through it, from its sender', async () => {
      await new Document({ name: 'Dune' }).save()

      expect(publisher.published).toHaveLength(1)
      expect(publisher.published[0].sender).toBe('background')
    })

    test('replaces the publisher set before', async () => {
      const other = new RecordingPublisher()
      BaseModel.usePublisher(other)

      await new Document({ name: 'Dune' }).save()

      expect(publisher.published).toEqual([])
      expect(other.published).toHaveLength(1)
    })
  })

  describe('#save', () => {
    test('runs the save and create callbacks around writing a draft, awaiting each', async () => {
      const download = new Download({ name: 'a.pdf' })

      await download.save()

      expect(download.calls).toEqual(['beforeSave', 'beforeCreate', 'afterCreate', 'afterSave'])
    })

    test('runs the save and update callbacks around writing a stored model\'s changes', async () => {
      const download = new Download({ name: 'a.pdf' })
      await download.save()
      download.calls = []
      download.status = 'running'

      await download.save()

      expect(download.calls).toEqual(['beforeSave', 'beforeUpdate', 'afterUpdate', 'afterSave'])
    })

    test('writes what the before-callbacks change', async () => {
      const download = new Download({ name: 'a.pdf' })

      await download.save()

      expect(await database.store('downloads').find(download.id)).toEqual(expect.objectContaining({ updatedAt: '2026-12-09T10:00:00.000Z' }))
    })

    test('runs no callbacks, and publishes nothing, for a stored model with no changes', async () => {
      const document = new Document({ name: 'Dune' })
      await document.save()
      document.calls = []
      publisher.published = []

      expect(await document.save()).toBe(true)
      expect(document.calls).toEqual([])
      expect(publisher.published).toEqual([])
    })

    test('runs no callbacks for an invalid model', async () => {
      const download = new Download({})

      expect(await download.save()).toBe(false)
      expect(download.calls).toEqual([])
    })

    test('writes nothing when a before-callback throws', async () => {
      const refusal = new Error('refused')
      class Refused extends Download {
        static { this.beforeCreate('refuse') }
        refuse () { throw refusal }
      }

      expect(await rejectionOf(new Refused({ name: 'a.pdf' }).save())).toBe(refusal)
      expect(await database.store('downloads').all()).toEqual([])
    })

    test('publishes the create event with every attribute, in declared order with the other callbacks', async () => {
      const document = new Document({ name: 'Dune', pages: 400 })

      await document.save()

      expect(publishedNames()).toEqual(['documents.created'])
      expect(publisher.published[0].payload).toEqual({ id: document.id, name: 'Dune', pages: 400 })
      expect(document.calls).toEqual(['first', 'last'])
    })

    test('publishes the event between the callbacks declared around it', async () => {
      const order = []
      publisher.publish = () => order.push('published')
      const document = new Document({ name: 'Dune' })
      document.calls = order

      await document.save()

      expect(order).toEqual(['first', 'published', 'last'])
    })

    test('publishes the update event with the id and the listed fields only', async () => {
      const document = new Document({ name: 'Dune', pages: 400 })
      await document.save()
      document.pages = 412

      await document.save()

      expect(publishedNames()).toEqual(['documents.created', 'documents.updated'])
      expect(publisher.published[1].payload).toEqual({ id: document.id, pages: 412 })
    })

    test('rejects with what the publisher throws, the model already written', async () => {
      const failure = new Error('cannot publish')
      publisher.publish = () => { throw failure }
      const document = new Document({ name: 'Dune' })

      expect(await rejectionOf(document.save())).toBe(failure)
      expect(await database.store('documents').all()).toHaveLength(1)
    })

    test('raises a PersistenceError, and writes nothing, when the model publishes events and no publisher is set', async () => {
      BaseModel.usePublisher(null)

      expect(await rejectionOf(new Document({ name: 'Dune' }).save())).toBeInstanceOf(PersistenceError)
      expect(await database.store('documents').all()).toEqual([])
    })

    test('needs no publisher for a model that publishes no events', async () => {
      BaseModel.usePublisher(null)

      expect(await new Download({ name: 'a.pdf' }).save()).toBe(true)
    })
  })

  describe('#destroy', () => {
    test('runs the destroy callbacks around deleting the record', async () => {
      const download = new Download({ name: 'a.pdf' })
      await download.save()
      download.calls = []

      await download.destroy()

      expect(download.calls).toEqual(['beforeDestroy', 'afterDestroy'])
      expect(await database.store('downloads').all()).toEqual([])
    })

    test('publishes the destroy event with every attribute', async () => {
      const document = new Document({ name: 'Dune', pages: 400 })
      await document.save()

      await document.destroy()

      expect(publishedNames()).toEqual(['documents.created', 'documents.destroyed'])
      expect(publisher.published[1].payload).toEqual({ id: document.id, name: 'Dune', pages: 400 })
    })

    test('raises a PersistenceError, and deletes nothing, when the model publishes events and no publisher is set', async () => {
      const document = new Document({ name: 'Dune' })
      await document.save()
      BaseModel.usePublisher(null)

      expect(await rejectionOf(document.destroy())).toBeInstanceOf(PersistenceError)
      expect(await database.store('documents').all()).toHaveLength(1)
    })
  })
})
