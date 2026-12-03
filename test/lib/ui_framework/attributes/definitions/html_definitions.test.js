import { AttributeError } from '../../../../../src/lib/ui_framework/errors.js'
import { BaseHtmlDefinition } from '../../../../../src/lib/ui_framework/attributes/definitions/html_definitions.js'

const definition = name => BaseHtmlDefinition.for(name)
const lookingUp = name => () => definition(name)

describe('BaseHtmlDefinition', () => {
  describe('.for', () => {
    test.each(['checked', 'disabled', 'hidden', 'required', 'readonly', 'open', 'multiple', 'selected', 'inert'])(
      'returns the boolean definition for %s', (name) => {
        expect(definition(name).constructor.name).toBe('BooleanHtmlDefinition')
      }
    )

    test.each(['type', 'href', 'role', 'tabindex', 'draggable', 'xlink:href'])(
      'returns the text definition for %s', (name) => {
        expect(definition(name).constructor.name).toBe('TextHtmlDefinition')
      }
    )

    test('refuses invalid attribute names', () => {
      expect(lookingUp('bad name')).toThrow('"bad name" is not a valid HTML attribute name')
      expect(lookingUp('x"y')).toThrow(AttributeError)
      expect(lookingUp('')).toThrow(AttributeError)
    })

    test('refuses class and style', () => {
      expect(lookingUp('class')).toThrow('"class" cannot be set as an HTML attribute; use classes')
      expect(lookingUp('style')).toThrow('"style" cannot be set as an HTML attribute; use classes')
    })

    test('refuses aria-* and data-* attributes', () => {
      expect(lookingUp('aria-busy')).toThrow('"aria-busy" cannot be set as an HTML attribute; use an AriaAttribute')
      expect(lookingUp('data-section')).toThrow('"data-section" cannot be set as an HTML attribute; use a DataAttribute')
    })

    test('refuses event handler attributes', () => {
      expect(lookingUp('onclick')).toThrow('"onclick" is an event handler attribute and cannot be set; use a Stimulus action')
    })

    test('puts the attribute on the error', () => {
      expect.assertions(2)
      try {
        definition('onclick')
      } catch (error) {
        expect(error).toBeInstanceOf(AttributeError)
        expect(error.attribute).toBe('onclick')
      }
    })
  })
})

describe('BooleanHtmlDefinition', () => {
  describe('#coerceValue', () => {
    test('is "" for a truthy value and null for a falsy one, never "false"', () => {
      expect(definition('disabled').coerceValue(true, 'disabled')).toBe('')
      expect(definition('disabled').coerceValue('disabled', 'disabled')).toBe('')
      expect(definition('disabled').coerceValue(false, 'disabled')).toBeNull()
      expect(definition('disabled').coerceValue(0, 'disabled')).toBeNull()
    })
  })

  describe('#acceptsMultipleValues', () => {
    test('is false', () => {
      expect(definition('hidden').acceptsMultipleValues).toBe(false)
    })
  })
})

describe('TextHtmlDefinition', () => {
  describe('#coerceValue', () => {
    test('writes the value as text', () => {
      expect(definition('type').coerceValue('button', 'type')).toBe('button')
      expect(definition('tabindex').coerceValue(-1, 'tabindex')).toBe('-1')
      expect(definition('draggable').coerceValue(false, 'draggable')).toBe('false')
    })
  })

  describe('#acceptsMultipleValues', () => {
    test('is false', () => {
      expect(definition('rel').acceptsMultipleValues).toBe(false)
    })
  })
})
