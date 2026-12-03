import { AttributeError } from '../../../../../../src/lib/ui_framework/errors.js'
import { actionParamDefinition } from '../../../../../../src/lib/ui_framework/attributes/definitions/stimulus/action_param_definition.js'

const NAME = 'data-yo-downloads--list-id-param'

describe('StimulusActionParamDefinition', () => {
  describe('#acceptsMultipleValues', () => {
    test('is false: a later action param with the same name replaces it', () => {
      expect(actionParamDefinition.acceptsMultipleValues).toBe(false)
    })
  })

  describe('#coerceValue', () => {
    test.each([
      ['plain text', 'd-42', 'd-42'],
      ['a number', 42, '42'],
      ['a boolean', false, 'false'],
      ['an array', [1, 'a'], '[1,"a"]'],
      ['an object', { id: 1 }, '{"id":1}'],
      ['text that reads as a number', '42', '"42"'],
      ['text that reads as a boolean', 'true', '"true"'],
      ['text that reads as null', 'null', '"null"']
    ])('writes %s so Stimulus reads it back unchanged', (_, value, written) => {
      expect(actionParamDefinition.coerceValue(value, NAME)).toBe(written)
    })

    test.each([undefined, null, NaN, () => {}, new Date(0)])('refuses %p', (value) => {
      expect(() => actionParamDefinition.coerceValue(value, NAME))
        .toThrow(AttributeError)
    })
  })
})
