import { AttributeError } from '../../../../../../src/lib/ui_framework/errors.js'
import { controllerDefinition } from '../../../../../../src/lib/ui_framework/attributes/definitions/stimulus/controller_definition.js'

describe('StimulusControllerDefinition', () => {
  describe('#acceptsMultipleValues', () => {
    test('is true: several controllers share data-controller', () => {
      expect(controllerDefinition.acceptsMultipleValues).toBe(true)
    })
  })

  describe('#coerceValue', () => {
    test('returns the identifier', () => {
      expect(controllerDefinition.coerceValue('yo-ui--button', 'data-controller')).toBe('yo-ui--button')
    })

    test('refuses an invalid identifier', () => {
      expect(() => controllerDefinition.coerceValue('Yo_UI-button', 'data-controller')).toThrow(AttributeError)
    })
  })
})
