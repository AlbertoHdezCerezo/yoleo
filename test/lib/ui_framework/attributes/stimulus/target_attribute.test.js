import { AttributeError } from '../../../../../src/lib/ui_framework/errors.js'
import { AttributeList } from '../../../../../src/lib/ui_framework/attributes/attribute_list.js'
import { StimulusTargetAttribute } from '../../../../../src/lib/ui_framework/attributes/stimulus/target_attribute.js'

describe('StimulusTargetAttribute', () => {
  describe('constructor', () => {
    test('checks the identifier', () => {
      expect(() => new StimulusTargetAttribute('Yo_UI-button', 'panel')).toThrow(AttributeError)
    })

    test.each(['panel', 'toggleButton', 'item2'])('accepts the camelCase name %p', (name) => {
      expect(() => new StimulusTargetAttribute('yo-ui--disclosure', name)).not.toThrow()
    })

    test.each(['Panel', 'toggle-button', 'toggle_button', '2nd', '', undefined])('refuses the name %p', (name) => {
      expect(() => new StimulusTargetAttribute('yo-ui--disclosure', name)).toThrow(AttributeError)
    })
  })

  describe('#domAttributeName', () => {
    test('is data-<identifier>-target', () => {
      expect(new StimulusTargetAttribute('yo-ui--disclosure', 'panel').domAttributeName).toBe('data-yo-ui--disclosure-target')
    })
  })

  describe('#domAttributeValue', () => {
    test('is the name', () => {
      expect(new StimulusTargetAttribute('yo-ui--disclosure', 'toggleButton').domAttributeValue).toBe('toggleButton')
    })
  })

  describe('#acceptsMultipleValuesInSameAttribute', () => {
    test('is true: an element can be several targets of one controller', () => {
      expect(new StimulusTargetAttribute('yo-ui--disclosure', 'panel').acceptsMultipleValuesInSameAttribute).toBe(true)
    })

    test('targets of one controller share its attribute; targets of other controllers keep their own', () => {
      const list = new AttributeList([
        new StimulusTargetAttribute('yo-ui--disclosure', 'panel'),
        new StimulusTargetAttribute('yo-ui--tabs', 'tab'),
        new StimulusTargetAttribute('yo-ui--disclosure', 'region'),
        new StimulusTargetAttribute('yo-ui--disclosure', 'panel')
      ])

      expect(list.toObject()).toEqual({
        'data-yo-ui--disclosure-target': 'panel region',
        'data-yo-ui--tabs-target': 'tab'
      })
    })
  })

  describe('#combine', () => {
    const region = new StimulusTargetAttribute('yo-ui--disclosure', 'region')

    test('is its own name when the element is no other target of that controller', () => {
      expect(region.combine(undefined)).toBe('region')
    })

    test('joins after the targets already on the element, in order', () => {
      expect(region.combine('panel')).toBe('panel region')
    })

    test('writes a name already on the element once', () => {
      expect(region.combine('region panel')).toBe('region panel')
    })
  })
})
