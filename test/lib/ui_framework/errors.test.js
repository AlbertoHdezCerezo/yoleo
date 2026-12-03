import { ArgumentError, AttributeError, DeclarationError, FrameworkError, describe as describeValue } from '../../../src/lib/ui_framework/errors.js'

describe('FrameworkError', () => {
  describe('constructor', () => {
    test('keeps the message and copies the details onto the error', () => {
      const error = new FrameworkError({ message: 'went wrong', attribute: 'aria-busy', value: 'yes' })

      expect(error).toBeInstanceOf(Error)
      expect(error.message).toBe('went wrong')
      expect(error.attribute).toBe('aria-busy')
      expect(error.value).toBe('yes')
    })
  })

  describe('#name', () => {
    test('is FrameworkError', () => {
      expect(String(new FrameworkError({ message: 'went wrong' }))).toBe('FrameworkError: went wrong')
    })
  })
})

describe('AttributeError', () => {
  describe('constructor', () => {
    test('builds a FrameworkError', () => {
      expect(new AttributeError({ message: 'x' })).toBeInstanceOf(FrameworkError)
    })
  })

  describe('#name', () => {
    test('is AttributeError', () => {
      const error = new AttributeError({ message: '"aria-expandd" is not a supported ARIA attribute name' })

      expect(error.name).toBe('AttributeError')
      expect(String(error)).toBe('AttributeError: "aria-expandd" is not a supported ARIA attribute name')
    })
  })
})

describe.each([
  ['DeclarationError', DeclarationError],
  ['ArgumentError', ArgumentError]
])('%s', (name, ErrorClass) => {
  describe('constructor', () => {
    test('builds a FrameworkError', () => {
      expect(new ErrorClass({ message: 'x' })).toBeInstanceOf(FrameworkError)
    })
  })

  describe('#name', () => {
    test(`is ${name}`, () => {
      expect(new ErrorClass({ message: 'x' }).name).toBe(name)
    })
  })
})

describe('describe', () => {
  test.each([
    ['yes', '"yes"'],
    [42, '42'],
    [NaN, 'NaN'],
    [null, 'null'],
    [undefined, 'undefined'],
    [[1], 'an array'],
    [{}, 'an object'],
    [() => {}, 'a function']
  ])('describes %p as %s', (value, expected) => {
    expect(describeValue(value)).toBe(expected)
  })
})
