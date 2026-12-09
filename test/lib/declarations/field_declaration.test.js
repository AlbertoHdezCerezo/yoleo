import { jest } from '@jest/globals'

import { BaseDefinition, DeclarationError, FieldDeclaration } from '../../../src/lib/declarations/index.js'
import { Field } from '../../../src/lib/declarations/field.js'
import { ValueIncludedInSetRule, ValueOfMatchingTypeRule, ValueRequiredRule } from '../../../src/lib/validations/index.js'

describe('FieldDeclaration', () => {
  describe('#name', () => {
    test('is the declared name', () => {
      expect(new FieldDeclaration('link', String).name).toBe('link')
    })
  })

  describe('#initialValue', () => {
    test('is the declared default value', () => {
      expect(new FieldDeclaration('status', String, { default: 'queued' }).initialValue).toBe('queued')
    })

    test('keeps a falsy default', () => {
      expect(new FieldDeclaration('attempts', Number, { default: 0 }).initialValue).toBe(0)
      expect(new FieldDeclaration('paired', Boolean, { default: false }).initialValue).toBe(false)
    })

    test('calls a default function each time', () => {
      const field = new FieldDeclaration('tags', Array, { default: () => ['new'] })

      expect(field.initialValue).toEqual(['new'])
      expect(field.initialValue).not.toBe(field.initialValue)
    })

    test('is null without a default', () => {
      [String, Number, Boolean].forEach(type => {
        expect(new FieldDeclaration('value', type).initialValue).toBeNull()
      })
    })

    test('is a fresh empty array for Array without a default', () => {
      const field = new FieldDeclaration('attempts', Array)

      expect(field.initialValue).toEqual([])
      expect(field.initialValue).not.toBe(field.initialValue)
    })

    test('is a fresh empty object for Object without a default', () => {
      const field = new FieldDeclaration('settings', Object)

      expect(field.initialValue).toEqual({})
      expect(field.initialValue).not.toBe(field.initialValue)
    })
  })

  describe('#initialValueFrom', () => {
    test('is the value given for the field', () => {
      expect(new FieldDeclaration('status', String, { default: 'queued' }).initialValueFrom({ status: 'running' })).toBe('running')
    })

    test('is the initial value when none is given, a given null included as given', () => {
      const field = new FieldDeclaration('status', String, { default: 'queued' })

      expect(field.initialValueFrom({})).toBe('queued')
      expect(field.initialValueFrom({ status: null })).toBeNull()
    })

    test('is normalised', () => {
      const field = new FieldDeclaration('site', String, { normalize: site => site.toLowerCase(), default: 'Example.org' })

      expect(field.initialValueFrom({ site: 'ArXiv.org' })).toBe('arxiv.org')
      expect(field.initialValueFrom({})).toBe('example.org')
    })
  })

  describe('#normalized', () => {
    test('is the value through the normaliser', () => {
      expect(new FieldDeclaration('site', String, { normalize: site => site.toLowerCase() }).normalized('ArXiv.org')).toBe('arxiv.org')
    })

    test.each([null, undefined])('is %p as it is, without calling the normaliser', value => {
      const normalize = jest.fn(site => site.toLowerCase())

      expect(new FieldDeclaration('site', String, { normalize }).normalized(value)).toBe(value)
      expect(normalize).not.toHaveBeenCalled()
    })

    test('is the value itself without a normaliser', () => {
      expect(new FieldDeclaration('site', String).normalized('ArXiv.org')).toBe('ArXiv.org')
    })
  })

  describe('#rules', () => {
    test('is a type rule alone for a field with no other option', () => {
      expect(new FieldDeclaration('name', String).rules.map(rule => rule.constructor)).toEqual([ValueOfMatchingTypeRule])
    })

    test('is required, type and in, in that order, for a field that declares them', () => {
      const status = new FieldDeclaration('status', String, { required: true, in: ['queued'] })

      expect(status.rules.map(rule => rule.constructor)).toEqual([ValueRequiredRule, ValueOfMatchingTypeRule, ValueIncludedInSetRule])
    })

    test('checks the declared type and allowed values', () => {
      const [type, allowed] = new FieldDeclaration('status', String, { in: ['queued'] }).rules

      expect(type.valueMatchesRuleConditions(1)).toBe(false)
      expect(allowed.valueMatchesRuleConditions('paused')).toBe(false)
      expect(allowed.valueMatchesRuleConditions('queued')).toBe(true)
    })
  })

  describe('#fieldOf', () => {
    test("is the instance's field, checking the value it holds", () => {
      const status = new FieldDeclaration('status', String, { in: ['queued'] })
      const field = status.fieldOf({ status: 'paused' })

      expect(field).toBeInstanceOf(Field)
      expect(field.errors().map(error => error.toObject())).toEqual([{ field: 'status', rule: 'in' }])
    })
  })

  describe('#validateDeclaration', () => {
    const definition = new BaseDefinition(class Download {})

    test('passes for a valid declaration', () => {
      const status = new FieldDeclaration('status', String, { in: ['queued'], default: 'queued' })

      expect(() => status.validateDeclaration(definition)).not.toThrow()
    })

    test('refuses a type outside the supported ones', () => {
      expect(() => new FieldDeclaration('createdAt', Date).validateDeclaration(definition)).toThrow(DeclarationError)
    })

    test('refuses a default outside its allowed values', () => {
      const status = new FieldDeclaration('status', String, { in: ['queued'], default: 'paused' })

      expect(() => status.validateDeclaration(definition)).toThrow(DeclarationError)
    })

    test('refuses a default function returning a value outside its allowed values', () => {
      const status = new FieldDeclaration('status', String, { in: ['queued'], default: () => 'paused' })

      expect(() => status.validateDeclaration(definition)).toThrow(DeclarationError)
    })

    test('accepts allowed values without a default', () => {
      const status = new FieldDeclaration('status', String, { in: ['queued'] })

      expect(() => status.validateDeclaration(definition)).not.toThrow()
    })
  })
})
