import { ValidationError } from '../../../src/lib/model/errors.js'

describe('ValidationError', () => {
  const error = new ValidationError({ model: 'Download', attribute: 'name', rule: 'nameHasNoSlash' })

  describe('#toObject', () => {
    test('is the model, the attribute and the rule, as plain data', () => {
      expect(error.toObject()).toEqual({ model: 'Download', attribute: 'name', rule: 'nameHasNoSlash' })
      expect(Object.getPrototypeOf(error.toObject())).toBe(Object.prototype)
    })
  })

  describe('.fromObject', () => {
    test('builds the error back from toObject()', () => {
      const rebuilt = ValidationError.fromObject(structuredClone(error.toObject()))

      expect(rebuilt).toBeInstanceOf(ValidationError)
      expect(rebuilt.toObject()).toEqual(error.toObject())
    })

    test('keeps an error about the whole model', () => {
      const whole = new ValidationError({ model: 'Download', rule: 'succeededHasAttempts' })

      expect(ValidationError.fromObject(whole.toObject()).attribute).toBeNull()
    })
  })
})
