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

    test.each(['type', 'role', 'tabindex', 'draggable', 'xlink:href'])(
      'returns the text definition for %s', (name) => {
        expect(definition(name).constructor.name).toBe('TextHtmlDefinition')
      }
    )

    test.each(['href', 'src', 'action', 'formaction'])(
      'returns a URL definition for %s', (name) => {
        expect(definition(name).constructor.name).toBe('UrlHtmlDefinition')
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

    test('refuses srcdoc', () => {
      expect(lookingUp('srcdoc')).toThrow(AttributeError)
      expect(lookingUp('srcdoc')).toThrow('"srcdoc" cannot be set: it renders a whole document from a string')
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

describe('UrlHtmlDefinition', () => {
  const coerce = (name, value) => definition(name).coerceValue(value, name)
  const coercing = (name, value) => () => coerce(name, value)

  describe('#coerceValue', () => {
    test.each([
      ['href', '/downloads'],
      ['href', 'downloads?page=2'],
      ['href', '#top'],
      ['href', '//example.com/paper.pdf'],
      ['href', 'https://example.com/paper.pdf'],
      ['href', 'http://example.com/paper.pdf'],
      ['href', 'HTTPS://example.com'],
      ['href', 'chrome-extension://abcdef/popup.html'],
      ['href', 'moz-extension://0123-4567/popup.html'],
      ['href', 'mailto:someone@example.com'],
      ['src', '/icon.png'],
      ['src', 'https://example.com/cover.png'],
      ['src', 'chrome-extension://abcdef/icon.png'],
      ['src', 'blob:https://example.com/0123-4567'],
      ['src', 'data:image/png;base64,iVBORw0KGgo='],
      ['src', 'data:image/jpeg;base64,/9j/4AAQ'],
      ['src', 'data:image/gif;base64,R0lGODlh'],
      ['src', 'data:image/webp;base64,UklGRg=='],
      ['src', 'data:IMAGE/PNG;base64,iVBORw0KGgo='],
      ['action', '/settings'],
      ['action', 'https://example.com/form'],
      ['formaction', 'moz-extension://0123-4567/save']
    ])('%s accepts %j and writes it as given', (name, value) => {
      expect(coerce(name, value)).toBe(value)
    })

    test.each([
      ['href', 'javascript:alert(1)', 'javascript:'],
      ['href', 'JaVaScRiPt:alert(1)', 'javascript:'],
      ['href', ' javascript:alert(1)', 'javascript:'],
      ['href', 'java\tscript:alert(1)', 'javascript:'],
      ['href', 'java\nscript:alert(1)', 'javascript:'],
      ['href', '\u0001javascript:alert(1)', 'javascript:'],
      ['href', 'vbscript:msgbox(1)', 'vbscript:'],
      ['href', 'data:text/html,<script>alert(1)</script>', 'data:'],
      ['href', 'data:image/png;base64,iVBORw0KGgo=', 'data:'],
      ['href', 'file:///etc/passwd', 'file:'],
      ['href', 'blob:https://example.com/0123-4567', 'blob:'],
      ['src', 'javascript:alert(1)', 'javascript:'],
      ['src', 'mailto:someone@example.com', 'mailto:'],
      ['src', 'file:///etc/passwd', 'file:'],
      ['action', 'javascript:alert(1)', 'javascript:'],
      ['action', 'mailto:someone@example.com', 'mailto:'],
      ['action', 'data:image/png;base64,iVBORw0KGgo=', 'data:'],
      ['formaction', 'javascript:alert(1)', 'javascript:'],
      ['formaction', 'blob:https://example.com/0123-4567', 'blob:']
    ])('%s refuses %j, naming the %s scheme', (name, value, scheme) => {
      expect(coercing(name, value)).toThrow(AttributeError)
      expect(coercing(name, value)).toThrow(`"${name}" does not accept the "${scheme}" scheme`)
    })

    test.each([
      'data:text/html,<script>alert(1)</script>',
      'data:image/svg+xml,<svg onload="alert(1)"/>',
      'data:,plain text'
    ])('src refuses the data: URL %j that is not a PNG, JPEG, GIF or WebP image', (value) => {
      expect(coercing('src', value))
        .toThrow('"src" accepts the "data:" scheme only for image/png, image/jpeg, image/gif, image/webp')
    })

    test('refuses a value that is not a valid URL', () => {
      expect(coercing('href', 'http://[')).toThrow(AttributeError)
      expect(coercing('href', 'http://[')).toThrow('"href" is not a valid URL')
    })

    test('puts the attribute and the scheme on the error, and never the value', () => {
      expect.assertions(4)
      const value = 'javascript:fetch("https://example.com/?token=secret")'
      try {
        coerce('href', value)
      } catch (error) {
        expect(error.attribute).toBe('href')
        expect(error.scheme).toBe('javascript:')
        expect(Object.values(error)).not.toContain(value)
        expect(error.message).not.toContain('secret')
      }
    })
  })

  describe('#acceptsMultipleValues', () => {
    test('is false', () => {
      expect(definition('href').acceptsMultipleValues).toBe(false)
    })
  })
})
