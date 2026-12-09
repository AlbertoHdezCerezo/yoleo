import { AttributeError } from '../../../../../src/lib/ui_framework/errors.js'
import { AttributeList } from '../../../../../src/lib/ui_framework/attributes/attribute_list.js'
import { StimulusActionAttribute } from '../../../../../src/lib/ui_framework/attributes/stimulus/action_attribute.js'

const action = (descriptor) => new StimulusActionAttribute({ event: 'click', identifier: 'yo-ui--button', method: 'press', ...descriptor })

describe('StimulusActionAttribute', () => {
  describe('constructor', () => {
    test('checks the identifier', () => {
      expect(() => action({ identifier: 'Yo_UI-button' })).toThrow(AttributeError)
    })

    test('refuses what Stimulus would not run', () => {
      expect(() => action({ options: ['quick'] })).toThrow(AttributeError)
    })
  })

  describe('#domAttributeName', () => {
    test('is data-action', () => {
      expect(action().domAttributeName).toBe('data-action')
    })
  })

  describe('#domAttributeValue', () => {
    test('is the descriptor', () => {
      expect(action({ event: 'keydown.enter', target: 'window', options: ['prevent'] }).domAttributeValue)
        .toBe('keydown.enter@window->yo-ui--button#press:prevent')
    })
  })

  describe('#acceptsMultipleValuesInSameAttribute', () => {
    test('is true: several actions share data-action', () => {
      expect(action().acceptsMultipleValuesInSameAttribute).toBe(true)
    })

    test('several actions render as one data-action, in the order added, which is the order Stimulus runs them', () => {
      const list = new AttributeList([
        action({ identifier: 'yo-downloads--new-download', method: 'start' })
      ]).merge([
        action({ identifier: 'yo-ui--analytics', method: 'track' }),
        action({ event: 'mouseenter', identifier: 'yo-ui--tooltip', method: 'show' }),
        action({ identifier: 'yo-ui--analytics', method: 'track' })
      ])

      expect(list.toObject()).toEqual({
        'data-action': 'click->yo-downloads--new-download#start click->yo-ui--analytics#track mouseenter->yo-ui--tooltip#show'
      })
    })

    test('the same method with different options is a different action, and both are kept', () => {
      const list = new AttributeList([action(), action({ options: ['prevent'] })])

      expect(list.toObject()).toEqual({ 'data-action': 'click->yo-ui--button#press click->yo-ui--button#press:prevent' })
    })
  })

  describe('#combine', () => {
    const track = action({ identifier: 'yo-ui--analytics', method: 'track' })

    test('is its own descriptor when the element has no other action', () => {
      expect(track.combine(undefined)).toBe('click->yo-ui--analytics#track')
    })

    test('joins after the actions already on the element, in order', () => {
      expect(track.combine('click->yo-ui--button#press')).toBe('click->yo-ui--button#press click->yo-ui--analytics#track')
    })

    test('writes a descriptor already on the element once', () => {
      expect(track.combine('click->yo-ui--analytics#track keydown.enter->yo-ui--button#press'))
        .toBe('click->yo-ui--analytics#track keydown.enter->yo-ui--button#press')
    })
  })
})
