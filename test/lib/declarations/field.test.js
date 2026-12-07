import { jest } from '@jest/globals'

import { BaseDefinition, DeclarationError, Field } from '../../../src/lib/declarations/index.js'

describe('Field', () => {
  describe('#name', () => {
    test('is the declared name', () => {
      expect(new Field('link', String).name).toBe('link')
    })
  })

  describe('#initialValue', () => {
    test('is the declared default value', () => {
      expect(new Field('status', String, { default: 'queued' }).initialValue).toBe('queued')
    })

    test('keeps a falsy default', () => {
      expect(new Field('attempts', Number, { default: 0 }).initialValue).toBe(0)
      expect(new Field('paired', Boolean, { default: false }).initialValue).toBe(false)
    })

    test('calls a default function each time', () => {
      const field = new Field('tags', Array, { default: () => ['new'] })

      expect(field.initialValue).toEqual(['new'])
      expect(field.initialValue).not.toBe(field.initialValue)
    })

    test('is null without a default', () => {
      [String, Number, Boolean].forEach(type => {
        expect(new Field('value', type).initialValue).toBeNull()
      })
    })

    test('is a fresh empty array for Array without a default', () => {
      const field = new Field('attempts', Array)

      expect(field.initialValue).toEqual([])
      expect(field.initialValue).not.toBe(field.initialValue)
    })

    test('is a fresh empty object for Object without a default', () => {
      const field = new Field('settings', Object)

      expect(field.initialValue).toEqual({})
      expect(field.initialValue).not.toBe(field.initialValue)
    })
  })

  describe('#initialValueFrom', () => {
    test('is the value given for the field', () => {
      expect(new Field('status', String, { default: 'queued' }).initialValueFrom({ status: 'running' })).toBe('running')
    })

    test('is the initial value when none is given, a given null included as given', () => {
      const field = new Field('status', String, { default: 'queued' })

      expect(field.initialValueFrom({})).toBe('queued')
      expect(field.initialValueFrom({ status: null })).toBeNull()
    })

    test('is normalised', () => {
      const field = new Field('site', String, { normalize: site => site.toLowerCase(), default: 'Example.org' })

      expect(field.initialValueFrom({ site: 'ArXiv.org' })).toBe('arxiv.org')
      expect(field.initialValueFrom({})).toBe('example.org')
    })
  })

  describe('#normalized', () => {
    test('is the value through the normaliser', () => {
      expect(new Field('site', String, { normalize: site => site.toLowerCase() }).normalized('ArXiv.org')).toBe('arxiv.org')
    })

    test.each([null, undefined])('is %p as it is, without calling the normaliser', value => {
      const normalize = jest.fn(site => site.toLowerCase())

      expect(new Field('site', String, { normalize }).normalized(value)).toBe(value)
      expect(normalize).not.toHaveBeenCalled()
    })

    test('is the value itself without a normaliser', () => {
      expect(new Field('site', String).normalized('ArXiv.org')).toBe('ArXiv.org')
    })
  })

  describe('#rulesBrokenBy', () => {
    describe('required', () => {
      const name = new Field('name', String, { required: true })

      test('is broken by null, undefined and an empty string', () => {
        [null, undefined, ''].forEach(value => {
          expect(name.rulesBrokenBy(value)).toEqual(['required'])
        })
      })

      test('passes with a value', () => {
        expect(name.rulesBrokenBy('a.pdf')).toEqual([])
      })

      test('skips the other rules when broken', () => {
        const status = new Field('status', Number, { required: true, in: [1, 2] })

        expect(status.rulesBrokenBy('')).toEqual(['required'])
      })

      test('does not apply to a field that is not required', () => {
        expect(new Field('name', String).rulesBrokenBy(null)).toEqual([])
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
        expect(new Field('value', type).rulesBrokenBy(right)).toEqual([])
      })

      test.each(values)('%p is broken by %p', (type, right, wrong) => {
        expect(new Field('value', type).rulesBrokenBy(wrong)).toEqual(['type'])
      })

      test('passes with a value that is not there', () => {
        [null, undefined].forEach(value => {
          expect(new Field('value', Number).rulesBrokenBy(value)).toEqual([])
        })
      })
    })

    describe('in', () => {
      const status = new Field('status', String, { in: ['queued', 'running'] })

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
    const definition = new BaseDefinition(class Download {})

    test('passes for a valid declaration', () => {
      const status = new Field('status', String, { in: ['queued'], default: 'queued' })

      expect(() => status.validateDeclaration(definition)).not.toThrow()
    })

    test('refuses a type outside the supported ones', () => {
      expect(() => new Field('createdAt', Date).validateDeclaration(definition)).toThrow(DeclarationError)
    })

    test('refuses a default outside its allowed values', () => {
      const status = new Field('status', String, { in: ['queued'], default: 'paused' })

      expect(() => status.validateDeclaration(definition)).toThrow(DeclarationError)
    })

    test('refuses a default function returning a value outside its allowed values', () => {
      const status = new Field('status', String, { in: ['queued'], default: () => 'paused' })

      expect(() => status.validateDeclaration(definition)).toThrow(DeclarationError)
    })

    test('accepts allowed values without a default', () => {
      const status = new Field('status', String, { in: ['queued'] })

      expect(() => status.validateDeclaration(definition)).not.toThrow()
    })
  })
})
