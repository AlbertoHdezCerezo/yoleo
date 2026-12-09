import { DeclarationError, FieldDeclaration, ValidationError, Validations } from '../../../src/lib/declarations/index.js'
import { EventDefinition } from '../../../src/lib/events/definition.js'

class DownloadChanged {
  percentOnlyWhileRunning (errors) { if (this.percent !== null && this.status !== 'running') errors.add('percent', 'percentOnlyWhileRunning') }
  isRunning (errors) { if (this.status !== 'running') errors.add(null, 'isRunning') }
}

const event = values => Object.assign(new DownloadChanged(), values)
const names = fieldDeclarations => fieldDeclarations.map(({ name }) => name)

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
    test('is the Validations the event declares', () => {
      expect(definition.validations).toBeInstanceOf(Validations)
    })
  })

  describe('#copy', () => {
    test('starts with every declaration of the original, owned by the subclass', () => {
      class Child extends DownloadChanged {}
      definition.declareName('download.changed')
      definition.declareField(new FieldDeclaration('percent', Number))
      definition.validations.declare(['percentOnlyWhileRunning'])
      const copy = definition.copy(Child)

      expect(copy.owner).toBe(Child)
      expect(copy.name).toBe('download.changed')
      expect(names(copy.fieldDeclarations)).toEqual(['percent'])
      expect(copy.errorsFor(event({ percent: 10 }))).toHaveLength(1)
    })

    test('adds to the copy without changing the original', () => {
      definition.declareName('download.changed')
      definition.declareField(new FieldDeclaration('id', String))
      const copy = definition.copy(class Child extends DownloadChanged {})
      copy.declareName('download.child')
      copy.declareField(new FieldDeclaration('percent', Number))
      copy.validations.declare(['isRunning'])

      expect(definition.name).toBe('download.changed')
      expect(names(definition.fieldDeclarations)).toEqual(['id'])
      expect(definition.errorsFor(event({ id: 'd1', status: 'queued' }))).toEqual([])
    })
  })

  describe('#errorsFor', () => {
    test("is a ValidationError per rule broken, the fields' rules first", () => {
      definition.declareField(new FieldDeclaration('id', String, { required: true }))
      definition.declareField(new FieldDeclaration('status', String, { in: ['queued', 'running'] }))
      definition.validations.declare(['isRunning'])

      const errors = definition.errorsFor(event({ id: null, status: 'paused' }))

      errors.forEach(error => expect(error).toBeInstanceOf(ValidationError))
      expect(errors.map(error => error.toObject())).toEqual([
        { field: 'id', rule: 'required' },
        { field: 'status', rule: 'in' },
        { field: null, rule: 'isRunning' }
      ])
    })

    test('is empty when no rule is broken', () => {
      definition.declareField(new FieldDeclaration('id', String, { required: true }))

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
        declared.declareField(new FieldDeclaration('status', String, { in: ['queued'], default: 'queued' }))
        declared.validations.declare(['isRunning'])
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
        declared.declareField(new FieldDeclaration('id', String))
        declared.declareField(new FieldDeclaration('id', String))
      })

      expect(() => twice.validate()).toThrow(DeclarationError)
    })

    test("raises a DeclarationError when a field's declaration is wrong", () => {
      const dated = definitionOf('validate.type', declared => declared.declareField(new FieldDeclaration('sentOn', Date)))

      expect(() => dated.validate()).toThrow(DeclarationError)
    })

    test('raises a DeclarationError when a validation has no method of its name', () => {
      const missing = definitionOf('validate.rule', declared => declared.validations.declare(['isPaused']))

      expect(() => missing.validate()).toThrow(DeclarationError)
    })

    test.each(['eventId', 'replyTo', 'sender', 'sentAt'])('raises a DeclarationError when a field is named %s, like a context field', name => {
      const context = definitionOf(`validate.context.${name}`, declared => declared.declareField(new FieldDeclaration(name, String)))

      expect(() => context.validate()).toThrow(DeclarationError)
    })
  })
})
