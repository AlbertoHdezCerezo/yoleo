import { DeclarationError } from '../../../src/lib/declarations/index.js'
import { Attribute } from '../../../src/lib/model/attribute.js'
import { ModelDefinition } from '../../../src/lib/model/definition.js'
import { ValidationError } from '../../../src/lib/model/errors.js'

class Download {
  nameHasNoSlash () { return !this.name.includes('/') }
  isQueued () { return this.status === 'queued' }
}

const download = values => Object.assign(new Download(), values)

describe('ModelDefinition', () => {
  let definition

  beforeEach(() => {
    definition = new ModelDefinition(Download)
  })

  describe('#declareAttribute', () => {
    test('records the attributes in declared order', () => {
      definition.declareAttribute(new Attribute('link', String))
      definition.declareAttribute(new Attribute('name', String))

      expect(definition.attributes.map(attribute => attribute.name)).toEqual(['link', 'name'])
    })
  })

  describe('#declareValidations', () => {
    test('records the validations, pointing at an attribute or at the whole model', () => {
      definition.declareAttribute(new Attribute('name', String))
      definition.declareAttribute(new Attribute('status', String))
      definition.declareValidations(['nameHasNoSlash'], { attribute: 'name' })
      definition.declareValidations(['isQueued'])

      const errors = definition.errorsFor(download({ name: 'a/b', status: 'running' }))

      expect(errors.map(({ attribute, rule }) => ({ attribute, rule }))).toEqual([
        { attribute: 'name', rule: 'nameHasNoSlash' },
        { attribute: null, rule: 'isQueued' }
      ])
    })
  })

  describe('#declares', () => {
    test('is whether an attribute of that name is declared', () => {
      definition.declareAttribute(new Attribute('link', String))

      expect(definition.declares('link')).toBe(true)
      expect(definition.declares('lnik')).toBe(false)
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
    test('starts with every declaration of the original', () => {
      definition.declareAttribute(new Attribute('name', String))
      definition.declareValidations(['nameHasNoSlash'], { attribute: 'name' })
      definition.declareStore('downloads')
      const copy = definition.copy(class Child extends Download {})

      expect(copy.attributes.map(attribute => attribute.name)).toEqual(['name'])
      expect(copy.errorsFor(download({ name: 'a/b' }))).toHaveLength(1)
      expect(copy.storeName).toBe('downloads')
    })

    test('adds to the copy without changing the original', () => {
      definition.declareAttribute(new Attribute('name', String))
      const copy = definition.copy(class Child extends Download {})
      copy.declareAttribute(new Attribute('size', Number))
      copy.declareValidations(['isQueued'])

      expect(definition.attributes.map(attribute => attribute.name)).toEqual(['name'])
      expect(definition.errorsFor(download({ name: 'a', status: 'running' }))).toEqual([])
    })
  })

  describe('#errorsFor', () => {
    test('is a ValidationError per rule broken', () => {
      definition.declareAttribute(new Attribute('name', String, { required: true }))

      const [error] = definition.errorsFor(download({ name: null }))

      expect(error).toBeInstanceOf(ValidationError)
      expect(error.attribute).toBe('name')
      expect(error.rule).toBe('required')
    })

    test('is empty when no rule is broken', () => {
      definition.declareAttribute(new Attribute('name', String, { required: true }))

      expect(definition.errorsFor(download({ name: 'a.pdf' }))).toEqual([])
    })
  })

  describe('#validate', () => {
    test('passes for a valid definition', () => {
      definition.declareAttribute(new Attribute('name', String))
      definition.declareValidations(['nameHasNoSlash'], { attribute: 'name' })

      expect(() => definition.validate()).not.toThrow()
    })

    test('refuses an attribute declared twice', () => {
      definition.declareAttribute(new Attribute('name', String))
      definition.declareAttribute(new Attribute('name', Number))

      expect(() => definition.validate()).toThrow(DeclarationError)
    })

    test('refuses a type outside the supported ones', () => {
      definition.declareAttribute(new Attribute('createdAt', Date))

      expect(() => definition.validate()).toThrow(DeclarationError)
    })

    test('refuses a default outside its allowed values', () => {
      definition.declareAttribute(new Attribute('status', String, { in: ['queued'], default: 'paused' }))

      expect(() => definition.validate()).toThrow(DeclarationError)
    })

    test('refuses a validation with no method of its name', () => {
      definition.declareValidations(['nameIsShort'])

      expect(() => definition.validate()).toThrow(DeclarationError)
    })

    test('finds a validation method a parent class defines', () => {
      definition = new ModelDefinition(class Child extends Download {})
      definition.declareValidations(['nameHasNoSlash'])

      expect(() => definition.validate()).not.toThrow()
    })
  })
})
