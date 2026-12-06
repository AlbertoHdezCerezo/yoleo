import { ValidationRule } from '../../../src/lib/declarations/validation_rule.js'

class Download {
  constructor (name) { this.name = name }
  nameHasNoSlash () { return !this.name.includes('/') }
  async nameIsFree () { return this.name !== 'taken.pdf' }
}

describe('ValidationRule', () => {
  describe('#name', () => {
    test('is the name of the rule', () => {
      expect(new ValidationRule('nameHasNoSlash', 'name').name).toBe('nameHasNoSlash')
    })
  })

  describe('#field', () => {
    test('is the field its error points at', () => {
      expect(new ValidationRule('nameHasNoSlash', 'name').field).toBe('name')
    })

    test('is null for a rule about the whole instance', () => {
      expect(new ValidationRule('nameHasNoSlash', null).field).toBeNull()
    })
  })

  describe('#isBrokenBy', () => {
    const rule = new ValidationRule('nameHasNoSlash', 'name')

    test("is true when the instance's method of the rule's name returns false", () => {
      expect(rule.isBrokenBy(new Download('a/b'))).toBe(true)
    })

    test('is false when the method returns true', () => {
      expect(rule.isBrokenBy(new Download('a.pdf'))).toBe(false)
    })
  })

  describe('#awaitIsBrokenBy', () => {
    const asyncRule = new ValidationRule('nameIsFree', 'name')

    test('is true when an async method of the rule\'s name resolves to false', async () => {
      expect(await asyncRule.awaitIsBrokenBy(new Download('taken.pdf'))).toBe(true)
    })

    test('is false when the async method resolves to true', async () => {
      expect(await asyncRule.awaitIsBrokenBy(new Download('a.pdf'))).toBe(false)
    })

    test('answers for a synchronous method too', async () => {
      const rule = new ValidationRule('nameHasNoSlash', 'name')

      expect(await rule.awaitIsBrokenBy(new Download('a/b'))).toBe(true)
      expect(await rule.awaitIsBrokenBy(new Download('a.pdf'))).toBe(false)
    })
  })
})
