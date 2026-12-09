import { BaseStimulusValueType } from './base_value_type.js'

/** Stimulus's String: any text, written as it is. */
export class StringValueType extends BaseStimulusValueType {
  /** @returns {string} */
  get typeName () {
    return 'String'
  }

  /** @returns {StringConstructor} */
  get nativeType () {
    return String
  }

  /** @returns {string} */
  emptyValue () {
    return ''
  }

  /**
   * @param {unknown} value
   * @returns {boolean}
   */
  matches (value) {
    return typeof value === 'string'
  }

  /**
   * @param {string} value
   * @returns {string}
   */
  serialize (value) {
    return value
  }
}
