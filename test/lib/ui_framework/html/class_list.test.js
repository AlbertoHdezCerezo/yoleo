import { ClassList } from '../../../../src/lib/ui_framework/html/class_list.js'

describe('ClassList', () => {
  const base = ClassList.from('tw:inline-flex tw:shadow-hard')

  describe('.from', () => {
    test('builds the list from a space-separated string', () => {
      expect(ClassList.from('  tw:a   tw:b ').toString()).toBe('tw:a tw:b')
    })

    test('builds the list from a hash: truthy switches a class on, falsy off', () => {
      expect(ClassList.from({ 'tw:a': true, 'tw:b': false, 'tw:c': 1, 'tw:d': 0 }).toString()).toBe('tw:a tw:c')
    })

    test('builds the list from an array of strings, hashes and arrays', () => {
      expect(ClassList.from(['tw:a', { 'tw:b': true, 'tw:c': false }, ['tw:d']]).toString()).toBe('tw:a tw:b tw:d')
    })

    test('builds an empty list from nothing, null or undefined', () => {
      expect(ClassList.from().toString()).toBe('')
      expect(ClassList.from(null).toString()).toBe('')
    })
  })

  describe('#merge', () => {
    test('adds new classes after the existing ones', () => {
      expect(base.merge('tw:w-full').toString()).toBe('tw:inline-flex tw:shadow-hard tw:w-full')
    })

    test('switches classes off with false in a hash, the last word winning', () => {
      expect(base.merge({ 'tw:shadow-hard': false, 'tw:w-full': true }).toString()).toBe('tw:inline-flex tw:w-full')
    })

    test('switches several classes with one hash key', () => {
      expect(base.merge({ 'tw:inline-flex tw:shadow-hard': false }).toString()).toBe('')
    })

    test('keeps the first position of a class switched off and on again', () => {
      expect(base.merge({ 'tw:inline-flex': false }).merge('tw:w-full tw:inline-flex').toString())
        .toBe('tw:inline-flex tw:shadow-hard tw:w-full')
    })

    test('leaves a class as it is for null or undefined in a hash', () => {
      expect(base.merge({ 'tw:shadow-hard': undefined, 'tw:w-full': null }).toString())
        .toBe('tw:inline-flex tw:shadow-hard')
    })

    test('does not remove a similar class: overrides are explicit', () => {
      expect(ClassList.from('tw:p-2').merge('tw:p-4').toString()).toBe('tw:p-2 tw:p-4')
    })

    test('returns a new list and leaves the original as it was', () => {
      const merged = base.merge('tw:w-full')

      expect(merged).not.toBe(base)
      expect(base.toString()).toBe('tw:inline-flex tw:shadow-hard')
    })
  })

  describe('#toString', () => {
    test('is the classes switched on, in order', () => {
      expect(ClassList.from(['tw:a', { 'tw:b': false }, 'tw:c']).toString()).toBe('tw:a tw:c')
    })
  })
})
