import { AttributeError } from '../../../../src/lib/ui_framework/errors.js'
import { HtmlAttribute } from '../../../../src/lib/ui_framework/attributes/html_attribute.js'

const build = (name, value) => () => new HtmlAttribute(name, value)
const anAttributeError = (fields) => expect.objectContaining({ name: 'AttributeError', ...fields })

describe('HtmlAttribute', () => {
  describe('constructor', () => {
    test('raises the definition error for an invalid or reserved name', () => {
      expect(build('bad name', 'x')).toThrow(AttributeError)
      expect(build('bad name', 'x')).toThrow(anAttributeError({ attribute: 'bad name' }))
      expect(build('aria-busy', 'true')).toThrow(anAttributeError({ attribute: 'aria-busy' }))
    })

    test('checks the name in lower case', () => {
      expect(build('STYLE', 'color: red')).toThrow(anAttributeError({ attribute: 'style' }))
      expect(build('onClick', 'alert(1)')).toThrow(anAttributeError({ attribute: 'onclick' }))
    })
  })

  describe('#domAttributeName', () => {
    test('is the name in lower case', () => {
      expect(new HtmlAttribute('tabIndex', 0).domAttributeName).toBe('tabindex')
    })

    test('keeps the case of viewBox, which an svg reads case-sensitively', () => {
      expect(new HtmlAttribute('viewBox', '0 0 16 16').domAttributeName).toBe('viewBox')
      expect(new HtmlAttribute('viewbox', '0 0 16 16').domAttributeName).toBe('viewBox')
    })
  })

  describe('#domAttributeValue', () => {
    test('is the value as the definition writes it', () => {
      expect(new HtmlAttribute('type', 'button').domAttributeValue).toBe('button')
      expect(new HtmlAttribute('tabindex', -1).domAttributeValue).toBe('-1')
      expect(new HtmlAttribute('hidden', true).domAttributeValue).toBe('')
      expect(new HtmlAttribute('disabled', false).domAttributeValue).toBeNull()
    })

    test('is null for null and undefined', () => {
      expect(new HtmlAttribute('href', null).domAttributeValue).toBeNull()
      expect(new HtmlAttribute('title', undefined).domAttributeValue).toBeNull()
    })
  })

  describe('#acceptsMultipleValuesInSameAttribute', () => {
    test('is false', () => {
      expect(new HtmlAttribute('rel', 'noopener').acceptsMultipleValuesInSameAttribute).toBe(false)
    })
  })
})
