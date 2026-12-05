import { AttributeError } from '../../../../src/lib/ui_framework/errors.js'
import { AriaAttribute } from '../../../../src/lib/ui_framework/attributes/aria_attribute.js'

const build = (key, value) => () => new AriaAttribute(key, value)
const anAttributeError = (fields) => expect.objectContaining({ name: 'AttributeError', ...fields })

describe('AriaAttribute', () => {
  describe('constructor', () => {
    test('accepts keys with or without the aria- prefix, in any case', () => {
      expect(build('busy', true)).not.toThrow()
      expect(build('aria-busy', true)).not.toThrow()
      expect(build('describedBy', 'hint')).not.toThrow()
    })

    test('raises the definition error for a key that is not a supported ARIA attribute', () => {
      expect(build('expandd', true)).toThrow(AttributeError)
      expect(build('aria-expandd', true)).toThrow(anAttributeError({ attribute: 'aria-expandd' }))
    })

    test('raises the definition error for a value the attribute does not accept', () => {
      expect(build('busy', 'yes')).toThrow(anAttributeError({ attribute: 'aria-busy', value: 'yes' }))
      expect(build('aria-current', 'today')).toThrow(anAttributeError({ attribute: 'aria-current', value: 'today' }))
    })
  })

  describe('#domAttributeName', () => {
    test('adds the aria- prefix once', () => {
      expect(new AriaAttribute('busy', true).domAttributeName).toBe('aria-busy')
      expect(new AriaAttribute('aria-busy', true).domAttributeName).toBe('aria-busy')
    })

    test('is in lower case', () => {
      expect(new AriaAttribute('describedBy', 'hint').domAttributeName).toBe('aria-describedby')
      expect(new AriaAttribute('ARIA-Busy', true).domAttributeName).toBe('aria-busy')
    })
  })

  describe('#domAttributeValue', () => {
    test('is the value as the definition writes it', () => {
      expect(new AriaAttribute('busy', true).domAttributeValue).toBe('true')
      expect(new AriaAttribute('level', 2).domAttributeValue).toBe('2')
      expect(new AriaAttribute('describedby', ['hint', 'error']).domAttributeValue).toBe('hint error')
    })

    test('is null for null and undefined', () => {
      expect(new AriaAttribute('expanded', undefined).domAttributeValue).toBeNull()
      expect(new AriaAttribute('label', null).domAttributeValue).toBeNull()
    })
  })

  describe('#acceptsMultipleValuesInSameAttribute', () => {
    test.each(['controls', 'describedby', 'flowto', 'labelledby', 'owns', 'relevant'])(
      'is true for the list aria-%s', (key) => {
        expect(new AriaAttribute(key, null).acceptsMultipleValuesInSameAttribute).toBe(true)
      }
    )

    test.each(['busy', 'activedescendant', 'details', 'current', 'label', 'level'])(
      'is false for aria-%s', (key) => {
        expect(new AriaAttribute(key, null).acceptsMultipleValuesInSameAttribute).toBe(false)
      }
    )
  })
})
