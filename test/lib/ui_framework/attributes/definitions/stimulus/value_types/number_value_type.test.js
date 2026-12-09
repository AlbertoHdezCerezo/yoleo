import { NumberValueType } from '../../../../../../../src/lib/ui_framework/attributes/definitions/stimulus/value_types/number_value_type.js'

const type = new NumberValueType()

describe('NumberValueType', () => {
  describe('#typeName', () => {
    test('is Number, as Stimulus names it', () => {
      expect(type.typeName).toBe('Number')
    })
  })

  describe('#nativeType', () => {
    test('is Number', () => {
      expect(type.nativeType).toBe(Number)
    })
  })

  describe('#emptyValue', () => {
    test('is 0', () => {
      expect(type.emptyValue()).toEqual(0)
    })
  })

  describe('#matches', () => {
    test.each([0, -1.5, 42])('matches %p', (value) => {
      expect(type.matches(value)).toBe(true)
    })

    test.each([NaN, Infinity, '42', null])('does not match %p', (value) => {
      expect(type.matches(value)).toBe(false)
    })
  })

  describe('#serialize', () => {
    test.each([[-1.5, '-1.5'], [0, '0']])('writes %p as %p, the way Stimulus reads it back', (value, text) => {
      expect(type.serialize(value)).toBe(text)
    })
  })
})
