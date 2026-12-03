import { BaseAttributeDefinition } from '../../../../../src/lib/ui_framework/attributes/definitions/base_attribute_definition.js'

class Incomplete extends BaseAttributeDefinition {}

describe('BaseAttributeDefinition', () => {
  describe('#acceptsMultipleValues', () => {
    test('is false unless a subclass says otherwise', () => {
      expect(new Incomplete().acceptsMultipleValues).toBe(false)
    })
  })

  describe('#coerceValue', () => {
    test('must be implemented by the subclass', () => {
      expect(() => new Incomplete().coerceValue('x', 'title'))
        .toThrow('Incomplete must implement coerceValue(value, attributeName)')
    })
  })
})
