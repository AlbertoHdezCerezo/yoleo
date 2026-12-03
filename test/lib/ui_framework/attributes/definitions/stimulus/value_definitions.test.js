import { AttributeError } from '../../../../../../src/lib/ui_framework/errors.js'
import { StimulusValueTypes } from '../../../../../../src/lib/ui_framework/attributes/definitions/stimulus/value_definitions.js'

const NAME = 'data-yo-ui--x-thing-value'

describe('StimulusValueTypes', () => {
  test('has the five types Stimulus supports, named as Stimulus names them', () => {
    expect(Object.keys(StimulusValueTypes)).toEqual(['String', 'Number', 'Boolean', 'Array', 'Object'])
  })

  test('is frozen', () => {
    expect(Object.isFrozen(StimulusValueTypes)).toBe(true)
  })

  describe('#coerceValue', () => {
    test.each([
      ['String', 'hello world', 'hello world'],
      ['Number', -1.5, '-1.5'],
      ['Boolean', true, 'true'],
      ['Boolean', false, 'false'],
      ['Array', [1, 'two', { three: 3 }], '[1,"two",{"three":3}]'],
      ['Object', { id: 'd-42', tags: ['a'] }, '{"id":"d-42","tags":["a"]}']
    ])('%s writes %p as %p, the way Stimulus reads it back', (name, value, written) => {
      expect(StimulusValueTypes[name].coerceValue(value, NAME)).toBe(written)
    })

    test('refuses a value of another type', () => {
      expect(() => StimulusValueTypes.Boolean.coerceValue('yes', NAME)).toThrow(AttributeError)
      expect(() => StimulusValueTypes.Number.coerceValue(NaN, NAME)).toThrow(AttributeError)
      expect(() => StimulusValueTypes.Object.coerceValue([], NAME)).toThrow(AttributeError)
    })
  })
})
