import { IncompatibleValueError } from '../../../../../../../src/lib/ui_framework/errors.js'
import { BaseStimulusValueType } from '../../../../../../../src/lib/ui_framework/attributes/definitions/stimulus/value_types/base_value_type.js'

class Incomplete extends BaseStimulusValueType {}

class EvenValueType extends BaseStimulusValueType {
  get typeName () { return 'Even' }
  matches (value) { return Number.isInteger(value) && value % 2 === 0 }
  serialize (value) { return `${value}` }
}

describe('BaseStimulusValueType', () => {
  describe.each(['typeName', 'nativeType'])('#%s', (getter) => {
    test('must be implemented by the subclass', () => {
      expect(() => new Incomplete()[getter]).toThrow(TypeError)
    })
  })

  describe.each([['emptyValue', []], ['matches', [1]], ['serialize', [1]]])('#%s', (method, args) => {
    test('must be implemented by the subclass', () => {
      expect(() => new Incomplete()[method](...args)).toThrow(TypeError)
    })
  })

  describe('#coerceValue', () => {
    test('serializes a value that matches the type', () => {
      expect(new EvenValueType().coerceValue(4)).toBe('4')
    })

    test('refuses a value that does not match, carrying it on the error', () => {
      expect(() => new EvenValueType().coerceValue(3))
        .toThrow(expect.objectContaining({ name: 'IncompatibleValueError', value: 3 }))
      expect(() => new EvenValueType().coerceValue('4')).toThrow(IncompatibleValueError)
    })
  })
})
