import { ObjectValueType } from '../../../../../../../src/lib/ui_framework/attributes/definitions/stimulus/value_types/object_value_type.js'

const type = new ObjectValueType()

describe('ObjectValueType', () => {
  describe('#typeName', () => {
    test('is Object, as Stimulus names it', () => {
      expect(type.typeName).toBe('Object')
    })
  })

  describe('#nativeType', () => {
    test('is Object', () => {
      expect(type.nativeType).toBe(Object)
    })
  })

  describe('#emptyValue', () => {
    test('is {}', () => {
      expect(type.emptyValue()).toEqual({})
    })

    test('is a new one on every call', () => {
      expect(type.emptyValue()).not.toBe(type.emptyValue())
    })
  })

  describe('#matches', () => {
    test.each([{}, { id: 'd-42' }, Object.create(null)])('matches %p', (value) => {
      expect(type.matches(value)).toBe(true)
    })

    test.each([[], new Date(0), new Map(), null, 'a'])('does not match %p', (value) => {
      expect(type.matches(value)).toBe(false)
    })
  })

  describe('#serialize', () => {
    test.each([[{ id: 'd-42', tags: ['a'] }, '{"id":"d-42","tags":["a"]}'], [{}, '{}']])('writes %p as %p, the way Stimulus reads it back', (value, text) => {
      expect(type.serialize(value)).toBe(text)
    })
  })
})
