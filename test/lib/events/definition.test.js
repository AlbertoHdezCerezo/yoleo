import { DeclarationError, Field, Fields, ValidationError, ValidationRules } from '../../../src/lib/declarations/index.js'
import { EventDefinition } from '../../../src/lib/events/definition.js'

class DownloadChanged {
  percentOnlyWhileRunning () { return this.percent === null || this.status === 'running' }
  isRunning () { return this.status === 'running' }
}

const event = values => Object.assign(new DownloadChanged(), values)
const names = fields => fields.all.map(field => field.name)

describe('EventDefinition', () => {
  let definition

  beforeEach(() => {
    definition = new EventDefinition(DownloadChanged)
  })

  describe('#declareName', () => {
    test('records the name', () => {
      definition.declareName('download.changed')

      expect(definition.name).toBe('download.changed')
    })
  })

  describe('#name', () => {
    test('is null until declared', () => {
      expect(definition.name).toBeNull()
    })
  })

  describe('#fields', () => {
    test('is the Fields the event declares, empty at first', () => {
      expect(definition.fields).toBeInstanceOf(Fields)
      expect(definition.fields.all).toEqual([])
    })
  })

  describe('#validationRules', () => {
    test('is the ValidationRules the event declares', () => {
      expect(definition.validationRules).toBeInstanceOf(ValidationRules)
    })
  })

  describe('#copy', () => {
    test('starts with every declaration of the original, owned by the subclass', () => {
      class Child extends DownloadChanged {}
      definition.declareName('download.changed')
      definition.fields.declare(new Field('percent', Number))
      definition.validationRules.declare(['percentOnlyWhileRunning'], { field: 'percent' })
      const copy = definition.copy(Child)

      expect(copy.owner).toBe(Child)
      expect(copy.name).toBe('download.changed')
      expect(names(copy.fields)).toEqual(['percent'])
      expect(copy.errorsFor(event({ percent: 10 }))).toHaveLength(1)
    })

    test('adds to the copy without changing the original', () => {
      definition.declareName('download.changed')
      definition.fields.declare(new Field('id', String))
      const copy = definition.copy(class Child extends DownloadChanged {})
      copy.declareName('download.child')
      copy.fields.declare(new Field('percent', Number))
      copy.validationRules.declare(['isRunning'])

      expect(definition.name).toBe('download.changed')
      expect(names(definition.fields)).toEqual(['id'])
      expect(definition.errorsFor(event({ id: 'd1', status: 'queued' }))).toEqual([])
    })
  })

  describe('#errorsFor', () => {
    test("is a ValidationError per rule broken, naming the event, the fields' rules first", () => {
      definition.fields.declare(new Field('id', String, { required: true }))
      definition.fields.declare(new Field('status', String, { in: ['queued', 'running'] }))
      definition.validationRules.declare(['isRunning'])

      const errors = definition.errorsFor(event({ id: null, status: 'paused' }))

      errors.forEach(error => expect(error).toBeInstanceOf(ValidationError))
      expect(errors.map(error => error.toObject())).toEqual([
        { owner: 'DownloadChanged', field: 'id', rule: 'required' },
        { owner: 'DownloadChanged', field: 'status', rule: 'in' },
        { owner: 'DownloadChanged', field: null, rule: 'isRunning' }
      ])
    })

    test('is empty when no rule is broken', () => {
      definition.fields.declare(new Field('id', String, { required: true }))

      expect(definition.errorsFor(event({ id: 'd1' }))).toEqual([])
    })
  })

  describe('#validate', () => {
    const definitionOf = (name, declare = () => {}) => {
      const declared = new EventDefinition(class extends DownloadChanged {})
      if (name) declared.declareName(name)
      declare(declared)
      return declared
    }

    test('passes a valid definition, and again on later calls', () => {
      const valid = definitionOf('validate.valid', declared => {
        declared.fields.declare(new Field('status', String, { in: ['queued'], default: 'queued' }))
        declared.validationRules.declare(['isRunning'])
      })

      expect(() => valid.validate()).not.toThrow()
      expect(() => valid.validate()).not.toThrow()
    })

    test('raises a DeclarationError when the name is missing', () => {
      expect(() => definitionOf(null).validate()).toThrow(DeclarationError)
    })

    test('raises a DeclarationError when another event already uses the name', () => {
      definitionOf('validate.taken').validate()

      expect(() => definitionOf('validate.taken').validate()).toThrow(DeclarationError)
    })

    test('raises a DeclarationError when a field is declared twice', () => {
      const twice = definitionOf('validate.field-twice', declared => {
        declared.fields.declare(new Field('id', String))
        declared.fields.declare(new Field('id', String))
      })

      expect(() => twice.validate()).toThrow(DeclarationError)
    })

    test("raises a DeclarationError when a field's declaration is wrong", () => {
      const dated = definitionOf('validate.type', declared => declared.fields.declare(new Field('sentOn', Date)))

      expect(() => dated.validate()).toThrow(DeclarationError)
    })

    test('raises a DeclarationError when a validation has no method of its name', () => {
      const missing = definitionOf('validate.rule', declared => declared.validationRules.declare(['isPaused']))

      expect(() => missing.validate()).toThrow(DeclarationError)
    })

    test.each(['eventId', 'replyTo', 'sender', 'sentAt'])('raises a DeclarationError when a field is named %s, like a context field', name => {
      const context = definitionOf(`validate.context.${name}`, declared => declared.fields.declare(new Field(name, String)))

      expect(() => context.validate()).toThrow(DeclarationError)
    })
  })
})
