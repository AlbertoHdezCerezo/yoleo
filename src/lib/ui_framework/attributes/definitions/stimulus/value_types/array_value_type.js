import { BaseStimulusValueType } from './base_value_type.js'

/** Stimulus's Array: an array, written as JSON. */
export class ArrayValueType extends BaseStimulusValueType {
  /** @returns {string} */
  get typeName () {
    return 'Array'
  }

  /** @returns {ArrayConstructor} */
  get nativeType () {
    return Array
  }

  /** @returns {unknown[]} */
  emptyValue () {
    return []
  }

  /**
   * @param {unknown} value
   * @returns {boolean}
   */
  matches (value) {
    return Array.isArray(value)
  }

  /**
   * @param {unknown[]} value
   * @returns {string}
   */
  serialize (value) {
    return JSON.stringify(value)
  }
}
