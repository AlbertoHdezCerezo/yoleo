import { BaseStimulusValueType } from './base_value_type.js'

/** Stimulus's Boolean: true or false. */
export class BooleanValueType extends BaseStimulusValueType {
  /** @returns {string} */
  get typeName () {
    return 'Boolean'
  }

  /** @returns {BooleanConstructor} */
  get nativeType () {
    return Boolean
  }

  /** @returns {boolean} */
  emptyValue () {
    return false
  }

  /**
   * @param {unknown} value
   * @returns {boolean}
   */
  matches (value) {
    return typeof value === 'boolean'
  }

  /**
   * @param {boolean} value
   * @returns {string}
   */
  serialize (value) {
    return String(value)
  }
}
