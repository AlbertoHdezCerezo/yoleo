import { DataAttribute } from '../../../../src/lib/ui_framework/attributes/data_attribute.js'

const build = (key, value) => () => new DataAttribute(key, value)

describe('DataAttribute', () => {
  describe('constructor', () => {
    test('accepts camelCase and kebab-case keys', () => {
      expect(build('testId', 'x')).not.toThrow()
      expect(build('test-id', 'x')).not.toThrow()
      expect(build('yo-common--button-busy-value', 'x')).not.toThrow()
    })

    test('refuses keys that are neither camelCase nor kebab-case', () => {
      const hint = 'is not a valid data attribute key; write it in camelCase (testId) or kebab-case (test-id)'
      expect(build('TestId', 'x')).toThrow(`"TestId" ${hint}`)
      expect(build('test-Id', 'x')).toThrow(`"test-Id" ${hint}`)
      expect(build('test_id', 'x')).toThrow(hint)
      expect(build('', 'x')).toThrow(hint)
      expect(build('test-', 'x')).toThrow(hint)
    })

    test('can be extended to build data-* names, as the Stimulus attributes do', () => {
      class TargetAttribute extends DataAttribute {
        constructor (identifier, name) { super(`${identifier}-target`, name) }
        get acceptsMultipleValuesInSameAttribute () { return true }
      }

      const target = new TargetAttribute('yo-common--disclosure', 'panel')

      expect(target.domAttributeName).toBe('data-yo-common--disclosure-target')
      expect(target.domAttributeValue).toBe('panel')
      expect(target.acceptsMultipleValuesInSameAttribute).toBe(true)
    })
  })

  describe('#domAttributeName', () => {
    test('turns a camelCase key into data-kebab-case', () => {
      expect(new DataAttribute('testId', 'x').domAttributeName).toBe('data-test-id')
      expect(new DataAttribute('section', 'x').domAttributeName).toBe('data-section')
    })

    test('keeps a kebab-case key as it is, double dashes included', () => {
      expect(new DataAttribute('test-id', 'x').domAttributeName).toBe('data-test-id')
      expect(new DataAttribute('yo-common--button-busy-value', 'x').domAttributeName)
        .toBe('data-yo-common--button-busy-value')
    })
  })

  describe('#domAttributeValue', () => {
    test('writes strings, numbers and booleans as strings', () => {
      expect(new DataAttribute('section', 'downloads').domAttributeValue).toBe('downloads')
      expect(new DataAttribute('step', 2).domAttributeValue).toBe('2')
      expect(new DataAttribute('open', false).domAttributeValue).toBe('false')
    })

    test('is null for null and undefined', () => {
      expect(new DataAttribute('size', null).domAttributeValue).toBeNull()
      expect(new DataAttribute('tone', undefined).domAttributeValue).toBeNull()
    })
  })

  describe('#acceptsMultipleValuesInSameAttribute', () => {
    test('is false', () => {
      expect(new DataAttribute('section', 'x').acceptsMultipleValuesInSameAttribute).toBe(false)
    })
  })
})
