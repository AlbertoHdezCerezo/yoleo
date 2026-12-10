import { BaseModel } from '../../../../src/lib/models/index.js'

class Download extends BaseModel {
  static {
    this.storedIn('downloads')
    this.attribute('name', String, { required: true })
    this.validates('nameHasNoSlash')
  }

  nameHasNoSlash (errors) { if (this.name?.includes('/')) errors.add('name', 'nameHasNoSlash') }
}

describe('ModelDefinitionDsl', () => {
  describe('.definition', () => {
    test('is kept per class', () => {
      expect(Download.definition).toBe(Download.definition)
      expect(Download.definition.owner).toBe(Download)
    })

    test("lets a subclass add to its parent's without changing it", () => {
      class SizedDownload extends Download {
        static { this.attribute('size', Number) }
      }

      expect(SizedDownload.definition.fieldDeclarations.map(({ name }) => name)).toEqual(['id', 'name', 'size'])
      expect(Download.definition.fieldDeclarations.map(({ name }) => name)).toEqual(['id', 'name'])
    })
  })

  describe('.storedIn', () => {
    test('declares the store', () => {
      expect(Download.definition.storeName).toBe('downloads')
    })

    test('declares the id attribute', () => {
      expect(Download.definition.declaresField('id')).toBe(true)
    })
  })

  describe('.attribute', () => {
    test('declares the attribute', () => {
      expect(Download.definition.declaresField('name')).toBe(true)
    })
  })

  describe.each([
    'beforeSave', 'afterSave', 'beforeCreate', 'afterCreate', 'beforeUpdate', 'afterUpdate', 'beforeDestroy', 'afterDestroy'
  ])('.%s', (moment) => {
    test('declares a callback at that moment', () => {
      class Stamped extends Download {
        static { this[moment]('stamp') }
        stamp () {}
      }

      expect(Stamped.definition.callbackDeclarationsFor(moment)).toHaveLength(1)
      expect(Download.definition.callbackDeclarationsFor(moment)).toEqual([])
    })
  })

  describe('.publishes', () => {
    test('declares the event, published after the moment named', () => {
      class Announced extends Download {
        static { this.publishes('AnnouncedCreated', { after: 'create', fields: ['name'] }) }
      }
      const [event] = Announced.definition.eventDeclarations

      expect(event.name).toBe('AnnouncedCreated')
      expect(Announced.definition.callbackDeclarationsFor('afterCreate')).toEqual([event])
    })
  })

  describe('.hasMany', () => {
    test('declares the association, with its method', () => {
      class Attempt extends BaseModel {
        static {
          this.storedIn('attempts')
          this.attribute('downloadId', String)
        }
      }
      class Tried extends Download {
        static { this.hasMany('attempts', { model: () => Attempt, foreignKey: 'downloadId' }) }
      }
      const [association] = Tried.definition.callbackDeclarationsFor('afterDestroy')

      expect(association.name).toBe('attempts')
      expect(Tried.prototype.attempts).toBeInstanceOf(Function)
      expect(Download.prototype.attempts).toBeUndefined()
    })
  })

  describe('.validates', () => {
    test('declares the rules, pointing their errors at the attribute', async () => {
      const errors = await Download.definition.errorsFor(new Download({ name: 'a/b' }))

      expect(errors.map(({ field, rule }) => ({ field, rule }))).toEqual([{ field: 'name', rule: 'nameHasNoSlash' }])
    })
  })
})
