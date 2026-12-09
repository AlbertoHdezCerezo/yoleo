import { StringValueType } from '../../../../../../../src/lib/ui_framework/attributes/definitions/stimulus/value_types/string_value_type.js'

const type = new StringValueType()

describe('StringValueType', () => {
  describe('#typeName', () => {
    test('is String, as Stimulus names it', () => {
      expect(type.typeName).toBe('String')
    })
  })

  describe('#nativeType', () => {
    test('is String', () => {
      expect(type.nativeType).toBe(String)
    })
  })

  describe('#emptyValue', () => {
    test('is the empty string', () => {
      expect(type.emptyValue()).toEqual('')
    })
  })

  describe('#matches', () => {
    test.each(['', 'hello world'])('matches %p', (value) => {
      expect(type.matches(value)).toBe(true)
    })

    test.each([1, true, null, undefined, ['a']])('does not match %p', (value) => {
      expect(type.matches(value)).toBe(false)
    })
  })

  describe('#serialize', () => {
    test.each([['hello world', 'hello world'], ['', '']])('writes %p as %p, the way Stimulus reads it back', (value, text) => {
      expect(type.serialize(value)).toBe(text)
    })
  })
})
