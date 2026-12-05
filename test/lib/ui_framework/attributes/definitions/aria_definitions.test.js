import ariaQuery from 'aria-query'
import { AttributeError } from '../../../../../src/lib/ui_framework/errors.js'
import { BaseAriaDefinition } from '../../../../../src/lib/ui_framework/attributes/definitions/aria_definitions.js'

const anAttributeError = (fields) => expect.objectContaining({ name: 'AttributeError', ...fields })

// Attributes aria-query knows that YoLeo refuses on purpose: deprecated in
// ARIA 1.2, or only in the ARIA 1.3 draft.
const LEFT_OUT = ['grabbed', 'dropeffect', 'braillelabel', 'brailleroledescription', 'description']

// The definition class for each aria-query value type.
const classFor = ({ type, allowundefined }) => ({
  boolean: allowundefined ? 'BooleanOrUndefinedAriaDefinition' : 'BooleanAriaDefinition',
  tristate: 'TristateAriaDefinition',
  token: 'TokenAriaDefinition',
  tokenlist: 'TokenListAriaDefinition',
  id: 'IdAriaDefinition',
  idlist: 'IdListAriaDefinition',
  integer: 'IntegerAriaDefinition',
  number: 'NumberAriaDefinition',
  string: 'StringAriaDefinition'
})[type]

const supported = [...ariaQuery.aria.entries()]
  .map(([name, definition]) => [name.replace(/^aria-/, ''), definition])
  .filter(([key]) => !LEFT_OUT.includes(key))

const definition = key => BaseAriaDefinition.for(key)
const coerce = (key, value) => definition(key).coerceValue(value, `aria-${key}`)
const coercing = (key, value) => () => coerce(key, value)

describe('BaseAriaDefinition', () => {
  describe('.for', () => {
    test('knows the 46 non-deprecated states and properties of WAI-ARIA 1.2', () => {
      expect(supported).toHaveLength(46)
    })

    test.each(supported)('returns the definition aria-query gives aria-%s', (key, expected) => {
      expect(definition(key).constructor.name).toBe(classFor(expected))
      if (expected.values) {
        const tokens = definition(key).expectedValues.replace(/^one (or more )?of /, '').split(', ')
        expect(tokens.sort()).toEqual(expected.values.map(String).sort())
      }
    })

    test.each(LEFT_OUT)('refuses the deprecated or draft aria-%s', (key) => {
      expect(() => definition(key)).toThrow(anAttributeError({ attribute: `aria-${key}` }))
    })

    test('refuses unknown keys and inherited object keys', () => {
      expect(() => definition('expandd')).toThrow(anAttributeError({ attribute: 'aria-expandd' }))
      expect(() => definition('toString')).toThrow(anAttributeError({ attribute: 'aria-toString' }))
    })

    test('puts the attribute on the error', () => {
      expect.assertions(1)
      try {
        definition('expandd')
      } catch (error) {
        expect(error.attribute).toBe('aria-expandd')
      }
    })
  })

  describe('#expectedValues', () => {
    test('must be implemented by the subclass', () => {
      class Incomplete extends BaseAriaDefinition {}

      expect(() => new Incomplete().expectedValues).toThrow(TypeError)
    })
  })

  describe('#invalidValueError', () => {
    test('carries the attribute and the value given', () => {
      const error = definition('busy').invalidValueError('yes', 'aria-busy')

      expect(error).toBeInstanceOf(AttributeError)
      expect(error.attribute).toBe('aria-busy')
      expect(error.value).toBe('yes')
    })
  })
})

describe('BooleanAriaDefinition', () => {
  describe('#coerceValue', () => {
    test.each(['atomic', 'busy', 'disabled', 'modal', 'multiline', 'multiselectable', 'readonly', 'required'])(
      'writes aria-%s as "true" or "false"', (key) => {
        expect(coerce(key, true)).toBe('true')
        expect(coerce(key, false)).toBe('false')
      }
    )

    test('refuses anything else', () => {
      expect(coercing('busy', 'true')).toThrow(anAttributeError({ attribute: 'aria-busy', value: 'true' }))
    })
  })
})

describe('BooleanOrUndefinedAriaDefinition', () => {
  describe('#coerceValue', () => {
    test.each(['expanded', 'hidden', 'selected'])('writes aria-%s as "true" or "false"', (key) => {
      expect(coerce(key, true)).toBe('true')
      expect(coerce(key, false)).toBe('false')
    })

    test('refuses anything else', () => {
      expect(coercing('expanded', 1)).toThrow(anAttributeError({ attribute: 'aria-expanded', value: 1 }))
    })
  })
})

describe('TristateAriaDefinition', () => {
  describe('#coerceValue', () => {
    test.each(['checked', 'pressed'])('accepts true, false or "mixed" for aria-%s', (key) => {
      expect(coerce(key, true)).toBe('true')
      expect(coerce(key, false)).toBe('false')
      expect(coerce(key, 'mixed')).toBe('mixed')
    })

    test('refuses anything else', () => {
      expect(coercing('checked', 'partly')).toThrow(anAttributeError({ attribute: 'aria-checked', value: 'partly' }))
    })
  })
})

describe('TokenAriaDefinition', () => {
  describe('#coerceValue', () => {
    test.each([
      ['autocomplete', 'both'],
      ['current', 'step'],
      ['haspopup', 'menu'],
      ['invalid', 'spelling'],
      ['live', 'polite'],
      ['orientation', 'vertical'],
      ['sort', 'ascending']
    ])('accepts a token of aria-%s', (key, token) => {
      expect(coerce(key, token)).toBe(token)
    })

    test('accepts booleans where true and false are tokens', () => {
      expect(coerce('current', true)).toBe('true')
      expect(coerce('haspopup', false)).toBe('false')
    })

    test('refuses a token that is not in the list', () => {
      expect(coercing('current', 'today')).toThrow(anAttributeError({ attribute: 'aria-current', value: 'today' }))
      expect(coercing('live', true)).toThrow(anAttributeError({ attribute: 'aria-live', value: true }))
    })
  })

  describe('#acceptsMultipleValues', () => {
    test('is false', () => {
      expect(definition('current').acceptsMultipleValues).toBe(false)
    })
  })
})

describe('TokenListAriaDefinition', () => {
  describe('#coerceValue', () => {
    test('accepts tokens of aria-relevant as an array or a space-separated string', () => {
      expect(coerce('relevant', ['additions', 'text'])).toBe('additions text')
      expect(coerce('relevant', 'removals')).toBe('removals')
    })

    test('refuses an unknown token', () => {
      expect(coercing('relevant', 'additions changes')).toThrow(anAttributeError({ attribute: 'aria-relevant', value: 'additions changes' }))
    })
  })

  describe('#acceptsMultipleValues', () => {
    test('is true', () => {
      expect(definition('relevant').acceptsMultipleValues).toBe(true)
    })
  })
})

describe('IdAriaDefinition', () => {
  describe('#coerceValue', () => {
    test.each(['activedescendant', 'details', 'errormessage'])('accepts one id for aria-%s', (key) => {
      expect(coerce(key, 'item-2')).toBe('item-2')
    })

    test('refuses several ids or an empty one', () => {
      expect(coercing('activedescendant', 'a b')).toThrow(anAttributeError({ attribute: 'aria-activedescendant', value: 'a b' }))
      expect(coercing('errormessage', '')).toThrow(anAttributeError({ attribute: 'aria-errormessage', value: '' }))
    })
  })

  describe('#acceptsMultipleValues', () => {
    test('is false', () => {
      expect(definition('details').acceptsMultipleValues).toBe(false)
    })
  })
})

describe('IdListAriaDefinition', () => {
  describe('#coerceValue', () => {
    test.each(['controls', 'describedby', 'flowto', 'labelledby', 'owns'])(
      'accepts a list of ids for aria-%s, as an array or a string', (key) => {
        expect(coerce(key, ['a', 'b'])).toBe('a b')
        expect(coerce(key, 'a  b')).toBe('a b')
      }
    )

    test('refuses an empty list or ids that are not strings', () => {
      expect(coercing('labelledby', [])).toThrow(anAttributeError({ attribute: 'aria-labelledby', value: [] }))
      expect(coercing('controls', [1])).toThrow(anAttributeError({ attribute: 'aria-controls', value: [1] }))
      expect(coercing('owns', ' ')).toThrow(anAttributeError({ attribute: 'aria-owns', value: ' ' }))
    })
  })

  describe('#acceptsMultipleValues', () => {
    test('is true', () => {
      expect(definition('describedby').acceptsMultipleValues).toBe(true)
    })
  })
})

describe('IntegerAriaDefinition', () => {
  describe('#coerceValue', () => {
    test.each(['colcount', 'colindex', 'colspan', 'level', 'posinset', 'rowcount', 'rowindex', 'rowspan', 'setsize'])(
      'accepts an integer for aria-%s', (key) => {
        expect(coerce(key, 3)).toBe('3')
      }
    )

    test('refuses anything else', () => {
      expect(coercing('level', 1.5)).toThrow(anAttributeError({ attribute: 'aria-level', value: 1.5 }))
      expect(coercing('level', '2')).toThrow(anAttributeError({ attribute: 'aria-level', value: '2' }))
    })
  })
})

describe('NumberAriaDefinition', () => {
  describe('#coerceValue', () => {
    test.each(['valuemax', 'valuemin', 'valuenow'])('accepts a number for aria-%s', (key) => {
      expect(coerce(key, 12.5)).toBe('12.5')
    })

    test('refuses a value that is not a finite number', () => {
      expect(coercing('valuenow', NaN)).toThrow(anAttributeError({ attribute: 'aria-valuenow', value: NaN }))
    })
  })
})

describe('StringAriaDefinition', () => {
  describe('#coerceValue', () => {
    test.each(['keyshortcuts', 'label', 'placeholder', 'roledescription', 'valuetext'])(
      'accepts a string for aria-%s', (key) => {
        expect(coerce(key, 'Some text')).toBe('Some text')
      }
    )

    test('refuses a value that is not a string', () => {
      expect(coercing('label', 42)).toThrow(anAttributeError({ attribute: 'aria-label', value: 42 }))
    })
  })
})
