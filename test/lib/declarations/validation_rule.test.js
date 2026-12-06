import { ValidationRule } from '../../../src/lib/declarations/validation_rule.js'

class Download {
  constructor (name) { this.name = name }
  nameHasNoSlash () { return !this.name.includes('/') }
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
})
