import { Attribute } from '../../../src/lib/model/index.js'
import { EventDefinition, Outcome } from '../../../src/lib/events/definition.js'
import { DeclarationError } from '../../../src/lib/declarations/index.js'
import { ValidationError } from '../../../src/lib/events/errors.js'

class DownloadChanged {
  percentOnlyWhileRunning () { return this.percent === null || this.status === 'running' }
  isRunning () { return this.status === 'running' }
}

const event = values => Object.assign(new DownloadChanged(), values)
const names = fields => fields.map(field => field.name)
const brokenRules = errors => errors.map(({ attribute, rule }) => ({ attribute, rule }))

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
    test('records the fields in declared order', () => {
      definition.declareField(new Attribute('id', String))
      definition.declareField(new Attribute('status', String))

      expect(names(definition.fieldsFor())).toEqual(['id', 'status'])
    })
  })

  describe('#declareValidations', () => {
    test('records the validations, pointing at a field or at the whole event', () => {
      definition.declareField(new Attribute('status', String))
      definition.declareField(new Attribute('percent', Number))
      definition.declareValidations(['percentOnlyWhileRunning'], { field: 'percent' })
      definition.declareValidations(['isRunning'])

      expect(brokenRules(definition.errorsFor(event({ status: 'queued', percent: 10 })))).toEqual([
        { attribute: 'percent', rule: 'percentOnlyWhileRunning' },
        { attribute: null, rule: 'isRunning' }
      ])
    })
  })

  describe('#declareOutcome', () => {
    test('records the outcomes and the fields each carries', () => {
      definition.declareOutcome(new Outcome('started', [new Attribute('download', Object)]))
      definition.declareOutcome(new Outcome('noAccount', []))

      expect(names(definition.fieldsFor({ outcome: 'started' }))).toEqual(['outcome', 'download'])
      expect(names(definition.fieldsFor({ outcome: 'noAccount' }))).toEqual(['outcome'])
    })
  })

  describe('#fieldsFor', () => {
    test('is the declared fields for an event with no outcomes', () => {
      definition.declareField(new Attribute('id', String))

      expect(names(definition.fieldsFor({ outcome: 'started' }))).toEqual(['id'])
    })

    test('is the outcome, the fields every outcome carries, then the outcome\'s own', () => {
      definition.declareField(new Attribute('id', String))
      definition.declareOutcome(new Outcome('started', [new Attribute('download', Object)]))

      expect(names(definition.fieldsFor({ outcome: 'started' }))).toEqual(['outcome', 'id', 'download'])
    })

    test('is only the outcome and the common fields for an outcome that is not declared', () => {
      definition.declareOutcome(new Outcome('started', [new Attribute('download', Object)]))

      expect(names(definition.fieldsFor({ outcome: 'paused' }))).toEqual(['outcome'])
    })

    test('makes the outcome required and one of the declared ones', () => {
      definition.declareOutcome(new Outcome('started', []))

      expect(brokenRules(definition.errorsFor(event({ outcome: null })))).toEqual([{ attribute: 'outcome', rule: 'required' }])
      expect(brokenRules(definition.errorsFor(event({ outcome: 'paused' })))).toEqual([{ attribute: 'outcome', rule: 'in' }])
    })
  })

  describe('#errorsFor', () => {
    beforeEach(() => {
      definition.declareField(new Attribute('id', String, { required: true }))
      definition.declareField(new Attribute('status', String, { in: ['queued', 'running'] }))
      definition.declareField(new Attribute('percent', Number))
      definition.declareValidations(['percentOnlyWhileRunning'], { field: 'percent' })
    })

    test('returns the built-in rules field by field, then the event\'s own, as ValidationErrors', () => {
      const errors = definition.errorsFor(event({ id: null, status: 'paused', percent: 10 }))

      errors.forEach(error => expect(error).toBeInstanceOf(ValidationError))
      expect(brokenRules(errors)).toEqual([
        { attribute: 'id', rule: 'required' },
        { attribute: 'status', rule: 'in' },
        { attribute: 'percent', rule: 'percentOnlyWhileRunning' }
      ])
    })

    test('skips a rule of the event\'s own pointing at a field that broke required', () => {
      definition.declareValidations(['isRunning'], { field: 'id' })

      expect(brokenRules(definition.errorsFor(event({ id: '', status: 'running', percent: null })))).toEqual([
        { attribute: 'id', rule: 'required' }
      ])
    })

    test('is empty when no rule is broken', () => {
      expect(definition.errorsFor(event({ id: 'd1', status: 'running', percent: 10 }))).toEqual([])
    })
  })

  describe('#copy', () => {
    test('starts with every declaration of the original', () => {
      definition.declareName('download.changed')
      definition.declareField(new Attribute('percent', Number))
      definition.declareValidations(['percentOnlyWhileRunning'], { field: 'percent' })
      definition.declareOutcome(new Outcome('started', []))
      const copy = definition.copy(class Child extends DownloadChanged {})

      expect(copy.name).toBe('download.changed')
      expect(names(copy.fieldsFor({ outcome: 'started' }))).toEqual(['outcome', 'percent'])
      expect(brokenRules(copy.errorsFor(event({ outcome: 'started', percent: 10 })))).toEqual([
        { attribute: 'percent', rule: 'percentOnlyWhileRunning' }
      ])
    })

    test('adds to the copy without changing the original', () => {
      definition.declareName('download.changed')
      definition.declareField(new Attribute('id', String))
      const copy = definition.copy(class Child extends DownloadChanged {})
      copy.declareName('download.child')
      copy.declareField(new Attribute('percent', Number))
      copy.declareValidations(['isRunning'])
      copy.declareOutcome(new Outcome('started', []))

      expect(definition.name).toBe('download.changed')
      expect(names(definition.fieldsFor())).toEqual(['id'])
      expect(definition.errorsFor(event({ id: 'd1', status: 'queued' }))).toEqual([])
    })
  })

  describe('#validate', () => {
    const definitionOf = (name, declare = () => {}) => {
      const eventClass = class extends DownloadChanged {}
      const declared = new EventDefinition(eventClass)
      if (name) declared.declareName(name)
      declare(declared)
      return declared
    }

    test('passes a valid definition, and again on later calls', () => {
      const valid = definitionOf('validate.valid', declared => {
        declared.declareField(new Attribute('status', String, { in: ['queued'], default: 'queued' }))
        declared.declareValidations(['isRunning'])
      })

      expect(() => valid.validate()).not.toThrow()
      expect(() => valid.validate()).not.toThrow()
    })

    test('lets two outcomes carry a field of the same name', () => {
      const valid = definitionOf('validate.shared-outcome-field', declared => {
        declared.declareOutcome(new Outcome('started', [new Attribute('download', Object)]))
        declared.declareOutcome(new Outcome('queued', [new Attribute('download', Object)]))
      })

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
        declared.declareField(new Attribute('id', String))
        declared.declareField(new Attribute('id', String))
      })

      expect(() => twice.validate()).toThrow(DeclarationError)
    })

    test('raises a DeclarationError when an outcome carries a field every outcome carries', () => {
      const twice = definitionOf('validate.outcome-field-twice', declared => {
        declared.declareField(new Attribute('id', String))
        declared.declareOutcome(new Outcome('started', [new Attribute('id', String)]))
      })

      expect(() => twice.validate()).toThrow(DeclarationError)
    })

    test('raises a DeclarationError when an answer declares a field named outcome', () => {
      const twice = definitionOf('validate.outcome-named-field', declared => {
        declared.declareOutcome(new Outcome('started', [new Attribute('outcome', String)]))
      })

      expect(() => twice.validate()).toThrow(DeclarationError)
    })

    test('raises a DeclarationError when an outcome is declared twice', () => {
      const twice = definitionOf('validate.outcome-twice', declared => {
        declared.declareOutcome(new Outcome('started', []))
        declared.declareOutcome(new Outcome('started', []))
      })

      expect(() => twice.validate()).toThrow(DeclarationError)
    })

    test('raises a DeclarationError when a field has a type outside the list', () => {
      const dated = definitionOf('validate.type', declared => declared.declareField(new Attribute('sentOn', Date)))

      expect(() => dated.validate()).toThrow(DeclarationError)
    })

    test('raises a DeclarationError when an outcome\'s field has a type outside the list', () => {
      const dated = definitionOf('validate.outcome-type', declared => {
        declared.declareOutcome(new Outcome('started', [new Attribute('startedOn', Date)]))
      })

      expect(() => dated.validate()).toThrow(DeclarationError)
    })

    test('raises a DeclarationError when a field\'s default is outside its allowed values', () => {
      const outside = definitionOf('validate.default', declared => {
        declared.declareField(new Attribute('status', String, { in: ['queued'], default: 'paused' }))
      })

      expect(() => outside.validate()).toThrow(DeclarationError)
    })

    test('raises a DeclarationError when a validation has no method of its name', () => {
      const missing = definitionOf('validate.rule', declared => declared.declareValidations(['isPaused']))

      expect(() => missing.validate()).toThrow(DeclarationError)
    })

    test.each(['requestId', 'sender', 'sentAt'])('raises a DeclarationError when a field is named %s, like a context field', name => {
      const context = definitionOf(`validate.context.${name}`, declared => declared.declareField(new Attribute(name, String)))

      expect(() => context.validate()).toThrow(DeclarationError)
    })

    test('raises a DeclarationError when an outcome\'s field is named like a context field', () => {
      const context = definitionOf('validate.outcome-context', declared => {
        declared.declareOutcome(new Outcome('started', [new Attribute('sender', String)]))
      })

      expect(() => context.validate()).toThrow(DeclarationError)
    })
  })
})
