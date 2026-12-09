import { FieldDeclaration, ValidationError } from '../../../src/lib/declarations/index.js'
import { Field } from '../../../src/lib/declarations/field.js'

const fieldOf = (declaration, value) => new Field(declaration, value)
const brokenRules = field => field.errors().map(({ rule }) => rule)

describe('Field', () => {
  describe('#errors', () => {
    test('is a ValidationError per rule broken, naming the field', () => {
      const [error] = fieldOf(new FieldDeclaration('status', String, { in: ['queued'] }), 'paused').errors()

      expect(error).toBeInstanceOf(ValidationError)
      expect(error.toObject()).toEqual({ field: 'status', rule: 'in' })
    })

    test('is empty for a value that breaks no rule', () => {
      expect(brokenRules(fieldOf(new FieldDeclaration('name', String, { required: true }), 'a.pdf'))).toEqual([])
    })

    describe('required', () => {
      const name = new FieldDeclaration('name', String, { required: true })

      test.each([null, undefined, ''])('is broken by %p', value => {
        expect(brokenRules(fieldOf(name, value))).toEqual(['required'])
      })

      test('is reported alone when broken', () => {
        const status = new FieldDeclaration('status', Number, { required: true, in: [1, 2] })

        expect(brokenRules(fieldOf(status, ''))).toEqual(['required'])
      })

      test('does not apply to a field that is not required', () => {
        expect(brokenRules(fieldOf(new FieldDeclaration('name', String), null))).toEqual([])
      })
    })

    describe('type', () => {
      test('is broken by a value of another type', () => {
        expect(brokenRules(fieldOf(new FieldDeclaration('size', Number), Number.NaN))).toEqual(['type'])
      })

      test('passes with a value that is not there', () => {
        expect(brokenRules(fieldOf(new FieldDeclaration('size', Number), null))).toEqual([])
      })
    })

    describe('in', () => {
      const status = new FieldDeclaration('status', String, { in: ['queued', 'running'] })

      test('is broken by a value that is not allowed', () => {
        expect(brokenRules(fieldOf(status, 'paused'))).toEqual(['in'])
      })

      test('passes with a value that is not there', () => {
        expect(brokenRules(fieldOf(status, null))).toEqual([])
      })

      test('runs after type', () => {
        expect(brokenRules(fieldOf(status, 1))).toEqual(['type', 'in'])
      })
    })
  })
})
