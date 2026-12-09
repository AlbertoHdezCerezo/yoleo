import { ValueRequiredRule } from '../../../../src/lib/validations/index.js'

describe('ValueRequiredRule', () => {
  const rule = new ValueRequiredRule()

  describe('#name', () => {
    test('is required', () => {
      expect(rule.name).toBe('required')
    })
  })

  describe('#valueMatchesRuleConditions', () => {
    test.each([null, undefined, ''])('is false for %p', value => {
      expect(rule.valueMatchesRuleConditions(value)).toBe(false)
    })

    test.each(['a.pdf', 0, false, [], {}])('is true for %p', value => {
      expect(rule.valueMatchesRuleConditions(value)).toBe(true)
    })
  })
})
