import { DeclarationError } from '../../../src/lib/declarations/index.js'
import { Attribute } from '../../../src/lib/model/attribute.js'
import { ModelDefinition } from '../../../src/lib/model/definition.js'

describe('Attribute', () => {
  describe('#name', () => {
    test('is the declared name', () => {
      expect(new Attribute('link', String).name).toBe('link')
    })
  })

  describe('#initialValue', () => {
    test('is the declared default value', () => {
      expect(new Attribute('status', String, { default: 'queued' }).initialValue).toBe('queued')
    })

    test('keeps a falsy default', () => {
      expect(new Attribute('attempts', Number, { default: 0 }).initialValue).toBe(0)
      expect(new Attribute('paired', Boolean, { default: false }).initialValue).toBe(false)
    })

    test('calls a default function each time', () => {
      const attribute = new Attribute('tags', Array, { default: () => ['new'] })

      expect(attribute.initialValue).toEqual(['new'])
      expect(attribute.initialValue).not.toBe(attribute.initialValue)
    })

    test('is null without a default', () => {
      [String, Number, Boolean].forEach(type => {
        expect(new Attribute('value', type).initialValue).toBeNull()
      })
    })

    test('is a fresh empty array for Array without a default', () => {
      const attribute = new Attribute('attempts', Array)

      expect(attribute.initialValue).toEqual([])
      expect(attribute.initialValue).not.toBe(attribute.initialValue)
    })

    test('is a fresh empty object for Object without a default', () => {
      const attribute = new Attribute('settings', Object)

      expect(attribute.initialValue).toEqual({})
      expect(attribute.initialValue).not.toBe(attribute.initialValue)
    })
  })

  describe('#rulesBrokenBy', () => {
    describe('required', () => {
      const name = new Attribute('name', String, { required: true })

      test('is broken by null, undefined and an empty string', () => {
        [null, undefined, ''].forEach(value => {
          expect(name.rulesBrokenBy(value)).toEqual(['required'])
        })
      })

      test('passes with a value', () => {
        expect(name.rulesBrokenBy('a.pdf')).toEqual([])
      })

      test('skips the other rules when broken', () => {
        const status = new Attribute('status', Number, { required: true, in: [1, 2] })

        expect(status.rulesBrokenBy('')).toEqual(['required'])
      })

      test('does not apply to an attribute that is not required', () => {
        expect(new Attribute('name', String).rulesBrokenBy(null)).toEqual([])
      })
    })

    describe('type', () => {
      const values = [
        [String, 'a.pdf', 1],
        [Number, 3, '3'],
        [Number, 3, Number.NaN],
        [Boolean, false, 'false'],
        [Array, ['a'], { 0: 'a' }],
        [Object, { a: 1 }, ['a']],
        [Object, { a: 1 }, new Date(0)]
      ]

      test.each(values)('%p passes with %p', (type, right) => {
        expect(new Attribute('value', type).rulesBrokenBy(right)).toEqual([])
      })

      test.each(values)('%p is broken by %p', (type, right, wrong) => {
        expect(new Attribute('value', type).rulesBrokenBy(wrong)).toEqual(['type'])
      })

      test('passes with a value that is not there', () => {
        [null, undefined].forEach(value => {
          expect(new Attribute('value', Number).rulesBrokenBy(value)).toEqual([])
        })
      })
    })

    describe('in', () => {
      const status = new Attribute('status', String, { in: ['queued', 'running'] })

      test('passes with an allowed value', () => {
        expect(status.rulesBrokenBy('running')).toEqual([])
      })

      test('is broken by a value that is not allowed', () => {
        expect(status.rulesBrokenBy('paused')).toEqual(['in'])
      })

      test('passes with a value that is not there', () => {
        expect(status.rulesBrokenBy(null)).toEqual([])
      })

      test('runs after type', () => {
        expect(status.rulesBrokenBy(1)).toEqual(['type', 'in'])
      })
    })
  })

  describe('#validateDeclaration', () => {
    const definition = new ModelDefinition(class Download {})

    test('passes for a valid declaration', () => {
      const status = new Attribute('status', String, { in: ['queued'], default: 'queued' })

      expect(() => status.validateDeclaration(definition)).not.toThrow()
    })

    test('refuses a type outside the supported ones', () => {
      expect(() => new Attribute('createdAt', Date).validateDeclaration(definition)).toThrow(DeclarationError)
    })

    test('refuses a default outside its allowed values', () => {
      const status = new Attribute('status', String, { in: ['queued'], default: 'paused' })

      expect(() => status.validateDeclaration(definition)).toThrow(DeclarationError)
    })

    test('refuses a default function returning a value outside its allowed values', () => {
      const status = new Attribute('status', String, { in: ['queued'], default: () => 'paused' })

      expect(() => status.validateDeclaration(definition)).toThrow(DeclarationError)
    })

    test('accepts allowed values without a default', () => {
      const status = new Attribute('status', String, { in: ['queued'] })

      expect(() => status.validateDeclaration(definition)).not.toThrow()
    })
  })
})
