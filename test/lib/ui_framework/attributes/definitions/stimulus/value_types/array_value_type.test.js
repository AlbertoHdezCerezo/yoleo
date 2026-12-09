import { ArrayValueType } from '../../../../../../../src/lib/ui_framework/attributes/definitions/stimulus/value_types/array_value_type.js'

const type = new ArrayValueType()

describe('ArrayValueType', () => {
  describe('#typeName', () => {
    test('is Array, as Stimulus names it', () => {
      expect(type.typeName).toBe('Array')
    })
  })

  describe('#nativeType', () => {
    test('is Array', () => {
      expect(type.nativeType).toBe(Array)
    })
  })

  describe('#emptyValue', () => {
    test('is []', () => {
      expect(type.emptyValue()).toEqual([])
    })

    test('is a new one on every call', () => {
      expect(type.emptyValue()).not.toBe(type.emptyValue())
    })
  })

  describe('#matches', () => {
    test.each([[[]], [[1, 'two']]])('matches %p', (value) => {
      expect(type.matches(value)).toBe(true)
    })

    test.each([{}, 'a', null])('does not match %p', (value) => {
      expect(type.matches(value)).toBe(false)
    })
  })

  describe('#serialize', () => {
    test.each([[[1, 'two', { three: 3 }], '[1,"two",{"three":3}]'], [[], '[]']])('writes %p as %p, the way Stimulus reads it back', (value, text) => {
      expect(type.serialize(value)).toBe(text)
    })
  })
})
