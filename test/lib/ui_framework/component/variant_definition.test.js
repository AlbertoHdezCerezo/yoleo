import { StimulusValueTypes } from '../../../../src/lib/ui_framework/index.js'
import { VariantDefinition } from '../../../../src/lib/ui_framework/component/variant_definition.js'

describe('VariantDefinition', () => {
  const size = new VariantDefinition('size', { small: 'tw:h-7', medium: 'tw:h-9' }, { default: 'medium' })
  const busy = new VariantDefinition('busy', { false: '', true: 'tw:opacity-60' }, { default: false })

  describe('#name', () => {
    test('is the declared name', () => {
      expect(size.name).toBe('size')
    })
  })

  describe('#default', () => {
    test('is the declared default key', () => {
      expect(size.default).toBe('medium')
      expect(busy.default).toBe(false)
    })
  })

  describe('#type', () => {
    test('is String for a choice between keys', () => {
      expect(size.type).toBe(StimulusValueTypes.String)
    })

    test('is Boolean for a yes/no variant', () => {
      expect(busy.type).toBe(StimulusValueTypes.Boolean)
    })

    test('is String when the keys only include false and true', () => {
      expect(new VariantDefinition('state', { false: '', true: '', mixed: '' }, { default: 'mixed' }).type)
        .toBe(StimulusValueTypes.String)
    })
  })

  describe('#allowed', () => {
    test('lists the keys, in order', () => {
      expect(size.allowed).toEqual(['small', 'medium'])
    })

    test('lists false and true for a yes/no variant', () => {
      expect(busy.allowed).toEqual([false, true])
    })
  })

  describe('#classesFor', () => {
    test('returns the classes of a key', () => {
      expect(size.classesFor('small')).toBe('tw:h-7')
    })

    test('takes a boolean for a yes/no variant', () => {
      expect(busy.classesFor(true)).toBe('tw:opacity-60')
      expect(busy.classesFor(false)).toBe('')
    })
  })
})
