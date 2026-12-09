import { BooleanValueType } from '../../../../../../../src/lib/ui_framework/attributes/definitions/stimulus/value_types/boolean_value_type.js'

const type = new BooleanValueType()

describe('BooleanValueType', () => {
  describe('#typeName', () => {
    test('is Boolean, as Stimulus names it', () => {
      expect(type.typeName).toBe('Boolean')
    })
  })

  describe('#nativeType', () => {
    test('is Boolean', () => {
      expect(type.nativeType).toBe(Boolean)
    })
  })

  describe('#emptyValue', () => {
    test('is false', () => {
      expect(type.emptyValue()).toEqual(false)
    })
  })

  describe('#matches', () => {
    test.each([true, false])('matches %p', (value) => {
      expect(type.matches(value)).toBe(true)
    })

    test.each(['true', 0, 1, null])('does not match %p', (value) => {
      expect(type.matches(value)).toBe(false)
    })
  })

  describe('#serialize', () => {
    test.each([[true, 'true'], [false, 'false']])('writes %p as %p, the way Stimulus reads it back', (value, text) => {
      expect(type.serialize(value)).toBe(text)
    })
  })
})
