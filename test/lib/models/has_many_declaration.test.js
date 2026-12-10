import { IDBFactory } from 'fake-indexeddb'

import { DeclarationError } from '../../../src/lib/declarations/index.js'
import { HasManyDeclaration } from '../../../src/lib/models/has_many_declaration.js'
import { BaseModel } from '../../../src/lib/models/index.js'
import { Database } from '../../../src/lib/storage/index.js'

// A download and its attempts, by a foreign key; notes that may belong to a download or a folder (`as`).
class Download extends BaseModel {
  static {
    this.storedIn('downloads')
    this.attribute('name', String)
    this.hasMany('attempts', { model: () => Attempt, foreignKey: 'downloadId', order: 'number', dependent: 'destroy' })
    this.hasMany('notes', { model: () => Note, as: 'notable', order: 'at' })
  }
}

class Folder extends BaseModel {
  static {
    this.storedIn('folders')
    this.hasMany('notes', { model: () => Note, as: 'notable', dependent: 'destroy' })
  }
}

class Attempt extends BaseModel {
  static {
    this.storedIn('attempts')
    this.attribute('downloadId', String)
    this.attribute('number', Number)
    this.afterDestroy('recordDestroyed')
  }

  static destroyed = []

  recordDestroyed () { Attempt.destroyed.push(this.id) }
}

class Note extends BaseModel {
  static {
    this.storedIn('notes')
    this.attribute('notableType', String)
    this.attribute('notableId', String)
    this.attribute('at', String)
  }
}

/** @returns {Promise<BaseModel>} the model, saved */
async function saved (Model, values = {}) {
  const model = new Model(values)
  await model.save()
  return model
}

const idsOf = models => models.map(({ id }) => id)

/** A model class to declare a wrong association on, so each test builds its own. */
function modelWith (declare, { stored = true } = {}) {
  return class Owner extends BaseModel {
    static {
      if (stored) this.storedIn('owners')
      declare(this)
    }
  }
}

describe('HasManyDeclaration', () => {
  beforeEach(async () => {
    BaseModel.useDatabase(await Database.open({ version: 1, stores: ['downloads', 'folders', 'attempts', 'notes'], indexedDB: new IDBFactory() }))
    Attempt.destroyed = []
  })

  describe('#name', () => {
    test('is the method the owner reads its models with', () => {
      expect(new HasManyDeclaration('attempts', { model: () => Attempt, foreignKey: 'downloadId' }).name).toBe('attempts')
    })
  })

  describe('#moment', () => {
    test('is afterDestroy', () => {
      expect(new HasManyDeclaration('attempts', { model: () => Attempt, foreignKey: 'downloadId' }).moment).toBe('afterDestroy')
    })
  })

  describe('#defineOn', () => {
    test('gives the owner the method that reads its models', async () => {
      const download = await saved(Download)
      const second = await saved(Attempt, { downloadId: download.id, number: 2 })
      const first = await saved(Attempt, { downloadId: download.id, number: 1 })
      await saved(Attempt, { downloadId: 'another', number: 1 })

      const attempts = await download.attempts()

      expect(idsOf(attempts)).toEqual([first.id, second.id])
      attempts.forEach(attempt => expect(attempt).toBeInstanceOf(Attempt))
    })

    test('gives none when nothing points at the owner', async () => {
      expect(await (await saved(Download)).attempts()).toEqual([])
    })

    test('with as, matches the owner by its store and its id', async () => {
      const download = await saved(Download)
      const later = await saved(Note, { notableType: 'downloads', notableId: download.id, at: '2026-12-10T10:00:01.000Z' })
      const earlier = await saved(Note, { notableType: 'downloads', notableId: download.id, at: '2026-12-10T10:00:00.000Z' })
      // Another kind of owner with the same id is not this one.
      await saved(Note, { notableType: 'folders', notableId: download.id, at: '2026-12-10T10:00:00.000Z' })

      expect(idsOf(await download.notes())).toEqual([earlier.id, later.id])
    })

    test('leaves a method of the owner\'s own in place, for validating to refuse', () => {
      const Owner = modelWith(model => {
        model.prototype.attempts = function () { return 'its own' }
        model.hasMany('attempts', { model: () => Attempt, foreignKey: 'downloadId' })
      })

      expect(Owner.prototype.attempts()).toBe('its own')
      expect(() => new Owner()).toThrow(DeclarationError)
    })
  })

  describe('#runOn', () => {
    test('with dependent destroy, destroys each of the owner\'s models through its own destroy', async () => {
      const download = await saved(Download)
      const attempt = await saved(Attempt, { downloadId: download.id, number: 1 })
      const other = await saved(Attempt, { downloadId: 'another', number: 1 })

      await download.destroy()

      expect(Attempt.destroyed).toEqual([attempt.id])
      expect(idsOf(await Attempt.search())).toEqual([other.id])
    })

    test('with dependent destroy and as, destroys the owner\'s only', async () => {
      const folder = await saved(Folder)
      await saved(Note, { notableType: 'folders', notableId: folder.id })
      const download = await saved(Download)
      const kept = await saved(Note, { notableType: 'downloads', notableId: download.id })

      await folder.destroy()

      expect(idsOf(await Note.search())).toEqual([kept.id])
    })

    test('without dependent, leaves them', async () => {
      const download = await saved(Download)
      const note = await saved(Note, { notableType: 'downloads', notableId: download.id })

      await download.destroy()

      expect(idsOf(await Note.search())).toEqual([note.id])
    })
  })

  describe('#validateDeclaration', () => {
    test('accepts a foreign key or as that the associated model declares', () => {
      expect(() => new Download()).not.toThrow()
      expect(() => new Folder()).not.toThrow()
    })

    test.each([
      ['an owner that is not stored', modelWith(model => model.hasMany('attempts', { model: () => Attempt, foreignKey: 'downloadId' }), { stored: false })],
      ['an owner with a method of that name', modelWith(model => {
        model.prototype.attempts = function () {}
        model.hasMany('attempts', { model: () => Attempt, foreignKey: 'downloadId' })
      })],
      ['an owner with an attribute of that name', modelWith(model => {
        model.attribute('attempts', Array)
        model.hasMany('attempts', { model: () => Attempt, foreignKey: 'downloadId' })
      })],
      ['both a foreign key and as', modelWith(model => model.hasMany('notes', { model: () => Note, foreignKey: 'notableId', as: 'notable' }))],
      ['neither a foreign key nor as', modelWith(model => model.hasMany('notes', { model: () => Note }))],
      ['a foreign key the model does not declare', modelWith(model => model.hasMany('attempts', { model: () => Attempt, foreignKey: 'ownerId' }))],
      ['an as whose attributes the model does not declare', modelWith(model => model.hasMany('attempts', { model: () => Attempt, as: 'notable' }))],
      ['an order the model does not declare', modelWith(model => model.hasMany('attempts', { model: () => Attempt, foreignKey: 'downloadId', order: 'at' }))],
      ['a dependent other than destroy', modelWith(model => model.hasMany('attempts', { model: () => Attempt, foreignKey: 'downloadId', dependent: 'nullify' }))]
    ])('refuses %s, naming the owner', (_, Owner) => {
      expect(() => new Owner()).toThrow(DeclarationError)
      expect(() => new Owner()).toThrow(expect.objectContaining({ owner: 'Owner' }))
    })
  })
})
