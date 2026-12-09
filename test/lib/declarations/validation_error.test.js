import { ValidationError } from '../../../src/lib/declarations/index.js'

const plain = { field: 'name', rule: 'nameHasNoSlash' }

describe('ValidationError', () => {
  describe('constructor', () => {
    test('builds a plain value, not an Error', () => {
      expect(new ValidationError(plain)).not.toBeInstanceOf(Error)
    })

    test('has no field for a rule about the whole instance', () => {
      expect(new ValidationError({ rule: 'succeededHasAttempts' }).field).toBeNull()
    })
  })

  describe('#field', () => {
    test('is the field the error is attached to', () => {
      expect(new ValidationError(plain).field).toBe('name')
    })
  })

  describe('#rule', () => {
    test('is the rule broken', () => {
      expect(new ValidationError(plain).rule).toBe('nameHasNoSlash')
    })
  })

  describe('#toObject', () => {
    test('is the field and the rule, as a plain object', () => {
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
      const object = new ValidationError({ rule: 'succeededHasAttempts' }).toObject()

      expect(ValidationError.fromObject(object).field).toBeNull()
    })
  })
})
