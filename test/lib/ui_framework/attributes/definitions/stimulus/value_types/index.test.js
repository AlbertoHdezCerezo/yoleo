import { StimulusValueTypes } from '../../../../../../../src/lib/ui_framework/attributes/definitions/stimulus/value_types/index.js'
import { StringValueType } from '../../../../../../../src/lib/ui_framework/attributes/definitions/stimulus/value_types/string_value_type.js'
import { NumberValueType } from '../../../../../../../src/lib/ui_framework/attributes/definitions/stimulus/value_types/number_value_type.js'
import { BooleanValueType } from '../../../../../../../src/lib/ui_framework/attributes/definitions/stimulus/value_types/boolean_value_type.js'
import { ArrayValueType } from '../../../../../../../src/lib/ui_framework/attributes/definitions/stimulus/value_types/array_value_type.js'
import { ObjectValueType } from '../../../../../../../src/lib/ui_framework/attributes/definitions/stimulus/value_types/object_value_type.js'

describe('StimulusValueTypes', () => {
  test('has the five types Stimulus supports, named as Stimulus names them', () => {
    expect(Object.keys(StimulusValueTypes)).toEqual(['String', 'Number', 'Boolean', 'Array', 'Object'])
  })

  test('holds one instance of each type', () => {
    expect(StimulusValueTypes.String).toBeInstanceOf(StringValueType)
    expect(StimulusValueTypes.Number).toBeInstanceOf(NumberValueType)
    expect(StimulusValueTypes.Boolean).toBeInstanceOf(BooleanValueType)
    expect(StimulusValueTypes.Array).toBeInstanceOf(ArrayValueType)
    expect(StimulusValueTypes.Object).toBeInstanceOf(ObjectValueType)
  })

  test('is frozen', () => {
    expect(Object.isFrozen(StimulusValueTypes)).toBe(true)
  })
})
