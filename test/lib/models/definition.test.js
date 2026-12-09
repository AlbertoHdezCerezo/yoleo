import { DeclarationError, Field, Fields, ValidationError, ValidationRules } from '../../../src/lib/declarations/index.js'
import { ModelDefinition } from '../../../src/lib/models/definition.js'

class Download {
  nameHasNoSlash () { return !this.name.includes('/') }
  isQueued () { return this.status === 'queued' }
}

const download = values => Object.assign(new Download(), values)
const names = fields => fields.all.map(field => field.name)

describe('ModelDefinition', () => {
  let definition

  beforeEach(() => {
    definition = new ModelDefinition(Download)
  })

  describe('#fields', () => {
    test('is the Fields the model declares, empty at first', () => {
      expect(definition.fields).toBeInstanceOf(Fields)
      expect(definition.fields.all).toEqual([])
    })
  })

  describe('#validationRules', () => {
    test('is the ValidationRules the model declares', () => {
      expect(definition.validationRules).toBeInstanceOf(ValidationRules)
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

  describe('#copy', () => {
    test('starts with every declaration of the original, owned by the subclass', async () => {
      class Child extends Download {}
      definition.fields.declare(new Field('name', String))
      definition.validationRules.declare(['nameHasNoSlash'], { field: 'name' })
      definition.declareStore('downloads')
      const copy = definition.copy(Child)

      expect(copy.owner).toBe(Child)
      expect(names(copy.fields)).toEqual(['name'])
      expect(await copy.errorsFor(download({ name: 'a/b' }))).toHaveLength(1)
      expect(copy.storeName).toBe('downloads')
    })

    test('adds to the copy without changing the original', async () => {
      definition.fields.declare(new Field('name', String))
      const copy = definition.copy(class Child extends Download {})
      copy.fields.declare(new Field('size', Number))
      copy.validationRules.declare(['isQueued'])

      expect(names(definition.fields)).toEqual(['name'])
      expect(await definition.errorsFor(download({ name: 'a', status: 'running' }))).toEqual([])
    })
  })

  describe('#errorsFor', () => {
    test("is a ValidationError per rule broken, naming the model, the field's rules first", async () => {
      definition.fields.declare(new Field('name', String, { required: true }))
      definition.fields.declare(new Field('status', String))
      definition.validationRules.declare(['isQueued'])

      const errors = await definition.errorsFor(download({ name: null, status: 'running' }))

      errors.forEach(error => expect(error).toBeInstanceOf(ValidationError))
      expect(errors.map(error => error.toObject())).toEqual([
        { owner: 'Download', field: 'name', rule: 'required' },
        { owner: 'Download', field: null, rule: 'isQueued' }
      ])
    })

    test('is empty when no rule is broken', async () => {
      definition.fields.declare(new Field('name', String, { required: true }))

      expect(await definition.errorsFor(download({ name: 'a.pdf' }))).toEqual([])
    })
  })

  describe('#validate', () => {
    test('passes for a valid definition', () => {
      definition.fields.declare(new Field('name', String))
      definition.validationRules.declare(['nameHasNoSlash'], { field: 'name' })

      expect(() => definition.validate()).not.toThrow()
    })

    test('refuses a field declared twice', () => {
      definition.fields.declare(new Field('name', String))
      definition.fields.declare(new Field('name', Number))

      expect(() => definition.validate()).toThrow(DeclarationError)
    })

    test('refuses a field whose declaration is wrong', () => {
      definition.fields.declare(new Field('createdAt', Date))

      expect(() => definition.validate()).toThrow(DeclarationError)
    })

    test('refuses a validation with no method of its name', () => {
      definition.validationRules.declare(['nameIsShort'])

      expect(() => definition.validate()).toThrow(DeclarationError)
    })
  })
})
