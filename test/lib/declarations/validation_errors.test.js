import { ValidationError } from '../../../src/lib/declarations/index.js'
import { ValidationErrors } from '../../../src/lib/declarations/validation_errors.js'

describe('ValidationErrors', () => {
  describe('#add', () => {
    test('adds a ValidationError for the field and the rule', () => {
      const errors = new ValidationErrors()
      errors.add('name', 'nameHasNoSlash')

      expect(errors.all[0]).toBeInstanceOf(ValidationError)
      expect(errors.all[0].toObject()).toEqual({ field: 'name', rule: 'nameHasNoSlash' })
    })
  })

  describe('#all', () => {
    test('is empty at first', () => {
      expect(new ValidationErrors().all).toEqual([])
    })

    test('keeps the order they were added in', () => {
      const errors = new ValidationErrors()
      errors.add('name', 'nameHasNoSlash')
      errors.add(null, 'isQueued')

      expect(errors.all.map(error => error.toObject())).toEqual([
        { field: 'name', rule: 'nameHasNoSlash' },
        { field: null, rule: 'isQueued' }
      ])
    })
  })
})
