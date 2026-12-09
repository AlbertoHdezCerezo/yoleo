import { ValueIncludedInSetRule } from '../../../../src/lib/validations/index.js'

describe('ValueIncludedInSetRule', () => {
  const rule = new ValueIncludedInSetRule(['queued', 'running'])

  describe('#name', () => {
    test('is in', () => {
      expect(rule.name).toBe('in')
    })
  })

  describe('#valueMatchesRuleConditions', () => {
    test('is true for an allowed value', () => {
      expect(rule.valueMatchesRuleConditions('running')).toBe(true)
    })

    test('is false for a value that is not allowed', () => {
      expect(rule.valueMatchesRuleConditions('paused')).toBe(false)
    })

    test.each([null, undefined])('is true for %p, a value that is not there', value => {
      expect(rule.valueMatchesRuleConditions(value)).toBe(true)
    })
  })
})
