import { BaseValidationRule } from '../../../src/lib/validations/index.js'

describe('BaseValidationRule', () => {
  describe('#name', () => {
    test('is the name the rule was built with', () => {
      expect(new BaseValidationRule('short').name).toBe('short')
    })
  })
})
