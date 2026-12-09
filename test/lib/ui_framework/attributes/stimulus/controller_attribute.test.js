import { AttributeError } from '../../../../../src/lib/ui_framework/errors.js'
import { AttributeList } from '../../../../../src/lib/ui_framework/attributes/attribute_list.js'
import { StimulusControllerAttribute } from '../../../../../src/lib/ui_framework/attributes/stimulus/controller_attribute.js'

describe('StimulusControllerAttribute', () => {
  describe('constructor', () => {
    test.each(['button', 'yo-ui--button', 'yo-downloads--new-download', 'a1--b2-c3'])('accepts the identifier %p', (identifier) => {
      expect(() => new StimulusControllerAttribute(identifier)).not.toThrow()
    })

    test.each(['Yo_UI-button', 'YoButton', 'yo_button', '1yo', '-yo', 'yo-', 'yo---button', 'yo button', '', 'yo--', undefined, null])(
      'refuses the identifier %p', (identifier) => {
        expect(() => new StimulusControllerAttribute(identifier)).toThrow(AttributeError)
      }
    )
  })

  describe('#domAttributeName', () => {
    test('is data-controller', () => {
      expect(new StimulusControllerAttribute('yo-ui--button').domAttributeName).toBe('data-controller')
    })
  })

  describe('#domAttributeValue', () => {
    test('is the identifier', () => {
      expect(new StimulusControllerAttribute('yo-ui--button').domAttributeValue).toBe('yo-ui--button')
    })
  })

  describe('#acceptsMultipleValuesInSameAttribute', () => {
    test('is true: several controllers share data-controller', () => {
      expect(new StimulusControllerAttribute('yo-ui--button').acceptsMultipleValuesInSameAttribute).toBe(true)
    })

    test('several controllers render as one data-controller, in the order added, each once', () => {
      const list = new AttributeList([new StimulusControllerAttribute('yo-ui--button'), new StimulusControllerAttribute('yo-ui--tooltip')])
        .merge([new StimulusControllerAttribute('yo-ui--button'), new StimulusControllerAttribute('yo-ui--menu')])

      expect(list.toObject()).toEqual({ 'data-controller': 'yo-ui--button yo-ui--tooltip yo-ui--menu' })
    })
  })

  describe('#combine', () => {
    const controller = new StimulusControllerAttribute('yo-ui--tooltip')

    test('is its own identifier when the element has no other controller', () => {
      expect(controller.combine(undefined)).toBe('yo-ui--tooltip')
    })

    test('joins after the controllers already on the element, in order', () => {
      expect(controller.combine('yo-ui--button')).toBe('yo-ui--button yo-ui--tooltip')
      expect(controller.combine('yo-ui--button yo-ui--menu')).toBe('yo-ui--button yo-ui--menu yo-ui--tooltip')
    })

    test('writes an identifier already on the element once', () => {
      expect(controller.combine('yo-ui--tooltip yo-ui--button')).toBe('yo-ui--tooltip yo-ui--button')
    })
  })
})
