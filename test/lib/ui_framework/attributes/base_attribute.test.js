import { BaseAttribute } from '../../../../src/lib/ui_framework/attributes/base_attribute.js'

class TitleAttribute extends BaseAttribute {
  #title

  constructor (title) {
    super()
    this.#title = title
  }

  get domAttributeName () { return 'title' }
  get domAttributeValue () { return this.#title }
}

class HeadersAttribute extends TitleAttribute {
  get domAttributeName () { return 'headers' }
  get acceptsMultipleValuesInSameAttribute () { return true }
}

class Incomplete extends BaseAttribute {}

describe('BaseAttribute', () => {
  describe('#domAttributeName', () => {
    test('must be implemented by the subclass', () => {
      expect(() => new Incomplete().domAttributeName).toThrow('Incomplete must implement get domAttributeName()')
    })
  })

  describe('#domAttributeValue', () => {
    test('must be implemented by the subclass', () => {
      expect(() => new Incomplete().domAttributeValue).toThrow('Incomplete must implement get domAttributeValue()')
    })
  })

  describe('#acceptsMultipleValuesInSameAttribute', () => {
    test('is false unless a subclass says otherwise', () => {
      expect(new TitleAttribute('x').acceptsMultipleValuesInSameAttribute).toBe(false)
    })
  })

  describe('#combine', () => {
    test('returns its own value, replacing the earlier one, when it does not accept multiple values', () => {
      expect(new TitleAttribute('Download').combine('Open')).toBe('Download')
      expect(new TitleAttribute('Download').combine(undefined)).toBe('Download')
    })

    test('adds its values after the earlier ones, each once, when it accepts multiple values', () => {
      expect(new HeadersAttribute('b c').combine('a b')).toBe('a b c')
      expect(new HeadersAttribute('a  a').combine(undefined)).toBe('a')
    })

    test('starts afresh after an earlier attribute removed the name', () => {
      expect(new HeadersAttribute('c').combine(null)).toBe('c')
    })

    test('returns null when its own value is null, removing the earlier values', () => {
      expect(new HeadersAttribute(null).combine('a b')).toBeNull()
      expect(new TitleAttribute(null).combine('Open')).toBeNull()
    })
  })
})
