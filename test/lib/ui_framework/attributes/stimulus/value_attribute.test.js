import { AttributeError } from '../../../../../src/lib/ui_framework/errors.js'
import { AttributeList } from '../../../../../src/lib/ui_framework/attributes/attribute_list.js'
import { StimulusValueTypes } from '../../../../../src/lib/ui_framework/attributes/definitions/stimulus/value_types/index.js'
import { StimulusValueAttribute } from '../../../../../src/lib/ui_framework/attributes/stimulus/value_attribute.js'

const busy = (value = false) => new StimulusValueAttribute('yo-ui--button', 'busy', value, StimulusValueTypes.Boolean)

describe('StimulusValueAttribute', () => {
  describe('constructor', () => {
    test('checks the identifier and the name', () => {
      expect(() => new StimulusValueAttribute('Button', 'busy', false, StimulusValueTypes.Boolean)).toThrow(AttributeError)
      expect(() => new StimulusValueAttribute('yo-ui--button', 'is-busy', false, StimulusValueTypes.Boolean))
        .toThrow(AttributeError)
    })

    test('refuses a value that does not match its type', () => {
      expect(() => busy('yes')).toThrow(AttributeError)
    })

    test.each([
      ['String', 'text', [1, true, null, undefined, [], {}]],
      ['Number', 3.5, ['3', NaN, Infinity, null, true]],
      ['Boolean', false, ['false', 0, null]],
      ['Array', [1, 'a'], ['[]', {}, null]],
      ['Object', { a: 1 }, [[], null, new Date(), 'x', new Map()]]
    ])('takes only values of its type: %s', (type, good, bad) => {
      const build = (value) => () => new StimulusValueAttribute('yo-ui--x', 'thing', value, StimulusValueTypes[type])
      expect(build(good)).not.toThrow()
      bad.forEach((value) => expect(build(value)).toThrow(AttributeError))
    })

    test('takes a null-prototype object as an Object', () => {
      expect(() => new StimulusValueAttribute('yo-ui--x', 'thing', Object.create(null), StimulusValueTypes.Object)).not.toThrow()
    })
  })

  describe('#domAttributeName', () => {
    test('is data-<identifier>-<name>-value, in kebab-case', () => {
      expect(busy().domAttributeName).toBe('data-yo-ui--button-busy-value')
      expect(new StimulusValueAttribute('yo-downloads--list', 'pageSize', 20, StimulusValueTypes.Number).domAttributeName)
        .toBe('data-yo-downloads--list-page-size-value')
    })
  })

  describe('#domAttributeValue', () => {
    test('is the value written by its type', () => {
      expect(busy(false).domAttributeValue).toBe('false')
      expect(new StimulusValueAttribute('yo-ui--x', 'items', ['a', 1], StimulusValueTypes.Array).domAttributeValue).toBe('["a",1]')
    })
  })

  describe('#acceptsMultipleValuesInSameAttribute', () => {
    test('is false: a later value with the same name replaces it', () => {
      expect(busy().acceptsMultipleValuesInSameAttribute).toBe(false)
    })

    test('so a later value with the same name replaces the earlier one in an AttributeList', () => {
      const list = new AttributeList([busy(false), new StimulusValueAttribute('yo-ui--button', 'label', 'Send', StimulusValueTypes.String)])
        .merge([busy(true)])

      expect(list.toObject()).toEqual({ 'data-yo-ui--button-busy-value': 'true', 'data-yo-ui--button-label-value': 'Send' })
    })
  })

  describe('#combine', () => {
    test('replaces the value already on the element', () => {
      expect(busy(true).combine('false')).toBe('true')
    })
  })
})
