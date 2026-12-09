import { BaseAttribute } from '../../../../src/lib/ui_framework/attributes/base_attribute.js'
import { AttributeError, IncompatibleValueError } from '../../../../src/lib/ui_framework/errors.js'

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

// A definition that accepts "ok" only, refusing anything else with the fields given.
const definitionRefusingWith = (fields) => ({
  coerceValue (value) {
    if (value === 'ok') return 'ok'
    throw new IncompatibleValueError({ message: 'expects "ok"', ...fields })
  }
})

describe('BaseAttribute', () => {
  describe('#domAttributeName', () => {
    test('must be implemented by the subclass', () => {
      expect(() => new Incomplete().domAttributeName).toThrow(TypeError)
    })
  })

  describe('#domAttributeValue', () => {
    test('must be implemented by the subclass', () => {
      expect(() => new Incomplete().domAttributeValue).toThrow(TypeError)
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

  describe('#coerceWith', () => {
    const title = new TitleAttribute('x')

    test('returns the value as the definition writes it', () => {
      expect(title.coerceWith(definitionRefusingWith({}), 'ok')).toBe('ok')
    })

    test('turns a refused value into an AttributeError naming the attribute', () => {
      expect(() => title.coerceWith(definitionRefusingWith({ value: 'no' }), 'no'))
        .toThrow(expect.objectContaining({ name: 'AttributeError', attribute: 'title', value: 'no' }))
    })

    test('keeps only the fields the definition gave', () => {
      expect.assertions(2)
      try {
        title.coerceWith(definitionRefusingWith({ scheme: 'javascript:' }), 'javascript:secret')
      } catch (error) {
        expect(error.scheme).toBe('javascript:')
        expect(Object.values(error)).not.toContain('javascript:secret')
      }
    })

    test('lets any other error through', () => {
      const failing = { coerceValue () { throw new TypeError('broken') } }
      expect(() => title.coerceWith(failing, 'ok')).toThrow(TypeError)
      expect(() => title.coerceWith(failing, 'ok')).not.toThrow(AttributeError)
    })
  })
})
