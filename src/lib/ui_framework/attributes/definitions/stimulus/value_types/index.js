import { StringValueType } from './string_value_type.js'
import { NumberValueType } from './number_value_type.js'
import { BooleanValueType } from './boolean_value_type.js'
import { ArrayValueType } from './array_value_type.js'
import { ObjectValueType } from './object_value_type.js'

/** @typedef {import('./base_value_type.js').BaseStimulusValueType} StimulusValueType */

/**
 * The five value types Stimulus supports, named as Stimulus names them: one
 * instance of each, so a type can be compared by identity.
 *
 * @type {Readonly<{ String: StringValueType, Number: NumberValueType, Boolean: BooleanValueType, Array: ArrayValueType, Object: ObjectValueType }>}
 */
export const StimulusValueTypes = Object.freeze({
  String: new StringValueType(),
  Number: new NumberValueType(),
  Boolean: new BooleanValueType(),
  Array: new ArrayValueType(),
  Object: new ObjectValueType()
})
