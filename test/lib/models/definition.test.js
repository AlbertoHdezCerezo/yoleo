import { DeclarationError, FieldDeclaration, ValidationError, Validations } from '../../../src/lib/declarations/index.js'
import { CallbackDeclaration } from '../../../src/lib/models/callback_declaration.js'
import { ModelDefinition } from '../../../src/lib/models/definition.js'
import { EventDeclaration } from '../../../src/lib/models/event_declaration.js'
import { HasManyDeclaration } from '../../../src/lib/models/has_many_declaration.js'

class Download {
  nameHasNoSlash (errors) { if (this.name?.includes('/')) errors.add('name', 'nameHasNoSlash') }
  isQueued (errors) { if (this.status !== 'queued') errors.add(null, 'isQueued') }
  stampUpdatedAt () {}
}

const download = values => Object.assign(new Download(), values)
const names = fieldDeclarations => fieldDeclarations.map(({ name }) => name)

describe('ModelDefinition', () => {
  let definition

  beforeEach(() => {
    definition = new ModelDefinition(Download)
  })

  describe('#declareField', () => {
    test('adds a field declaration, in declared order', () => {
      const name = new FieldDeclaration('name', String)
      const size = new FieldDeclaration('size', Number)
      definition.declareField(name)
      definition.declareField(size)

      expect(definition.fieldDeclarations).toEqual([name, size])
    })
  })

  describe('#declaresField', () => {
    test('is whether a field of that name is declared', () => {
      definition.declareField(new FieldDeclaration('name', String))

      expect(definition.declaresField('name')).toBe(true)
      expect(definition.declaresField('size')).toBe(false)
    })
  })

  describe('#fieldDeclarations', () => {
    test('is empty at first', () => {
      expect(definition.fieldDeclarations).toEqual([])
    })
  })

  describe('#validations', () => {
    test('is the Validations the model declares', () => {
      expect(definition.validations).toBeInstanceOf(Validations)
    })
  })

  describe('#declareStore', () => {
    test('records the store the model lives in', () => {
      definition.declareStore('downloads')

      expect(definition.storeName).toBe('downloads')
    })
  })

  describe('#storeName', () => {
    test('is null for a model that declares no store', () => {
      expect(definition.storeName).toBeNull()
    })
  })

  describe('#declareCallback', () => {
    test('adds the callback to those of its moment', () => {
      const callback = new CallbackDeclaration('beforeSave', 'stampUpdatedAt')

      definition.declareCallback(callback)

      expect(definition.callbackDeclarationsFor('beforeSave')).toEqual([callback])
    })
  })

  describe('#declareEvent', () => {
    test('adds the event, which is also an after-callback of its moment', () => {
      const event = new EventDeclaration('DownloadCreated', { after: 'create' })

      definition.declareEvent(event)

      expect(definition.eventDeclarations).toEqual([event])
      expect(definition.callbackDeclarationsFor('afterCreate')).toEqual([event])
    })
  })

  describe('#declareAssociation', () => {
    test('adds the association, which is also an afterDestroy callback, and defines its method on the model', () => {
      class Owner {}
      const owned = new ModelDefinition(Owner)
      const association = new HasManyDeclaration('attempts', { model: () => Download, foreignKey: 'downloadId' })

      owned.declareAssociation(association)

      expect(owned.callbackDeclarationsFor('afterDestroy')).toEqual([association])
      expect(Owner.prototype.attempts).toBeInstanceOf(Function)
    })
  })

  describe('#callbackDeclarationsFor', () => {
    test('is the callbacks of the moment, events included, in declared order', () => {
      const before = new CallbackDeclaration('beforeSave', 'stampUpdatedAt')
      const first = new CallbackDeclaration('afterCreate', 'stampUpdatedAt')
      const event = new EventDeclaration('DownloadCreated', { after: 'create' })
      const last = new CallbackDeclaration('afterCreate', 'isQueued')
      definition.declareCallback(before)
      definition.declareCallback(first)
      definition.declareEvent(event)
      definition.declareCallback(last)

      expect(definition.callbackDeclarationsFor('afterCreate')).toEqual([first, event, last])
    })

    test('is empty for a moment with no callbacks', () => {
      expect(definition.callbackDeclarationsFor('afterDestroy')).toEqual([])
    })
  })

  describe('#eventDeclarations', () => {
    test('is empty for a model that publishes no events', () => {
      expect(definition.eventDeclarations).toEqual([])
    })
  })

  describe('#events', () => {
    test('is each event the model publishes, by name, built once', () => {
      definition.declareStore('downloads')
      definition.declareField(new FieldDeclaration('id', String))
      definition.declareEvent(new EventDeclaration('DownloadCreated', { after: 'create' }))

      expect(Object.keys(definition.events)).toEqual(['DownloadCreated'])
      expect(definition.events.DownloadCreated.definition.name).toBe('downloads.created')
      expect(definition.events).toBe(definition.events)
    })

    test('raises a DeclarationError when the declarations are wrong', () => {
      definition.declareEvent(new EventDeclaration('DownloadCreated', { after: 'create' }))

      expect(() => definition.events).toThrow(DeclarationError)
    })
  })

  describe('#copy', () => {
    test('starts with every declaration of the original, owned by the subclass', async () => {
      class Child extends Download {}
      definition.declareField(new FieldDeclaration('name', String))
      definition.validations.declare(['nameHasNoSlash'])
      definition.declareStore('downloads')
      const copy = definition.copy(Child)

      expect(copy.owner).toBe(Child)
      expect(names(copy.fieldDeclarations)).toEqual(['name'])
      expect(await copy.errorsFor(download({ name: 'a/b' }))).toHaveLength(1)
      expect(copy.storeName).toBe('downloads')
    })

    test('keeps the callbacks and events of the original, and adds to them without changing it', () => {
      const callback = new CallbackDeclaration('beforeSave', 'stampUpdatedAt')
      const event = new EventDeclaration('DownloadCreated', { after: 'create' })
      definition.declareCallback(callback)
      definition.declareEvent(event)
      const copy = definition.copy(class Child extends Download {})
      copy.declareCallback(new CallbackDeclaration('beforeSave', 'isQueued'))

      expect(copy.callbackDeclarationsFor('beforeSave')).toHaveLength(2)
      expect(copy.eventDeclarations).toEqual([event])
      expect(definition.callbackDeclarationsFor('beforeSave')).toEqual([callback])
    })

    test('adds to the copy without changing the original', async () => {
      definition.declareField(new FieldDeclaration('name', String))
      const copy = definition.copy(class Child extends Download {})
      copy.declareField(new FieldDeclaration('size', Number))
      copy.validations.declare(['isQueued'])

      expect(names(definition.fieldDeclarations)).toEqual(['name'])
      expect(await definition.errorsFor(download({ name: 'a', status: 'running' }))).toEqual([])
    })
  })

  describe('#errorsFor', () => {
    test("is a ValidationError per rule broken, the field's rules first", async () => {
      definition.declareField(new FieldDeclaration('name', String, { required: true }))
      definition.declareField(new FieldDeclaration('status', String))
      definition.validations.declare(['isQueued'])

      const errors = await definition.errorsFor(download({ name: null, status: 'running' }))

      errors.forEach(error => expect(error).toBeInstanceOf(ValidationError))
      expect(errors.map(error => error.toObject())).toEqual([
        { field: 'name', rule: 'required' },
        { field: null, rule: 'isQueued' }
      ])
    })

    test('is empty when no rule is broken', async () => {
      definition.declareField(new FieldDeclaration('name', String, { required: true }))

      expect(await definition.errorsFor(download({ name: 'a.pdf' }))).toEqual([])
    })
  })

  describe('#validate', () => {
    test('passes for a valid definition', () => {
      definition.declareField(new FieldDeclaration('name', String))
      definition.validations.declare(['nameHasNoSlash'])

      expect(() => definition.validate()).not.toThrow()
    })

    test('refuses a field declared twice', () => {
      definition.declareField(new FieldDeclaration('name', String))
      definition.declareField(new FieldDeclaration('name', Number))

      expect(() => definition.validate()).toThrow(DeclarationError)
    })

    test('refuses a field whose declaration is wrong', () => {
      definition.declareField(new FieldDeclaration('createdAt', Date))

      expect(() => definition.validate()).toThrow(DeclarationError)
    })

    test('refuses a validation with no method of its name', () => {
      definition.validations.declare(['nameIsShort'])

      expect(() => definition.validate()).toThrow(DeclarationError)
    })

    test('refuses a callback whose declaration is wrong', () => {
      definition.declareCallback(new CallbackDeclaration('beforeSave', 'stampCreatedAt'))

      expect(() => definition.validate()).toThrow(DeclarationError)
    })

    test('refuses an event whose declaration is wrong', () => {
      definition.declareEvent(new EventDeclaration('DownloadCreated', { after: 'create' }))

      expect(() => definition.validate()).toThrow(DeclarationError)
    })

    test('refuses two events published at the same moment', () => {
      definition.declareStore('downloads')
      definition.declareEvent(new EventDeclaration('DownloadCreated', { after: 'create' }))
      definition.declareEvent(new EventDeclaration('FileCreated', { after: 'create' }))

      expect(() => definition.validate()).toThrow(DeclarationError)
    })
  })
})
