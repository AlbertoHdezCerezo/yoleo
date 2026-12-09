import { ValueOfMatchingTypeRule } from '../../../../src/lib/validations/index.js'

describe('ValueOfMatchingTypeRule', () => {
  describe('.TYPES', () => {
    test('is String, Number, Boolean, Array and Object', () => {
      expect(ValueOfMatchingTypeRule.TYPES).toEqual([String, Number, Boolean, Array, Object])
    })
  })

  describe('#name', () => {
    test('is type', () => {
      expect(new ValueOfMatchingTypeRule(String).name).toBe('type')
    })
  })

  describe('#valueMatchesRuleConditions', () => {
    const values = [
      [String, 'a.pdf', 1],
      [Number, 3, '3'],
      [Number, 3, Number.NaN],
      [Number, 3, Number.POSITIVE_INFINITY],
      [Boolean, false, 'false'],
      [Array, ['a'], { 0: 'a' }],
      [Object, { a: 1 }, ['a']],
      [Object, Object.create(null), new Date(0)]
    ]

    test.each(values)('%p is true for %p', (type, right) => {
      expect(new ValueOfMatchingTypeRule(type).valueMatchesRuleConditions(right)).toBe(true)
    })

    test.each(values)('%p is false for %p', (type, _right, wrong) => {
      expect(new ValueOfMatchingTypeRule(type).valueMatchesRuleConditions(wrong)).toBe(false)
    })

    test.each([null, undefined])('is true for %p, a value that is not there', value => {
      expect(new ValueOfMatchingTypeRule(Number).valueMatchesRuleConditions(value)).toBe(true)
    })
  })
})
