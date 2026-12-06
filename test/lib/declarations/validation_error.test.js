import { DeclarationsError, ValidationError } from '../../../src/lib/declarations/index.js'

const plain = { owner: 'Download', field: 'name', rule: 'nameHasNoSlash' }

describe('ValidationError', () => {
  describe('constructor', () => {
    test('builds a DeclarationsError', () => {
      expect(new ValidationError(plain)).toBeInstanceOf(DeclarationsError)
    })

    test('keeps the owner, the field and the rule', () => {
      const error = new ValidationError(plain)

      expect(error.owner).toBe('Download')
      expect(error.field).toBe('name')
      expect(error.rule).toBe('nameHasNoSlash')
    })

    test('has no field for a rule about the whole instance', () => {
      expect(new ValidationError({ owner: 'Download', rule: 'succeededHasAttempts' }).field).toBeNull()
    })
  })

  describe('#name', () => {
    test('is ValidationError', () => {
      expect(new ValidationError(plain).name).toBe('ValidationError')
    })
  })

  describe('#toObject', () => {
    test('is the owner, the field and the rule, as a plain object', () => {
      const object = new ValidationError(plain).toObject()

      expect(Object.getPrototypeOf(object)).toBe(Object.prototype)
      expect(object).toEqual(plain)
    })
  })

  describe('.fromObject', () => {
    test('builds back the error toObject returned', () => {
      const error = ValidationError.fromObject(new ValidationError(plain).toObject())

      expect(error).toBeInstanceOf(ValidationError)
      expect(error.toObject()).toEqual(plain)
    })

    test('builds back an error about the whole instance', () => {
      const object = new ValidationError({ owner: 'Download', rule: 'succeededHasAttempts' }).toObject()

      expect(ValidationError.fromObject(object).field).toBeNull()
    })
  })
})
