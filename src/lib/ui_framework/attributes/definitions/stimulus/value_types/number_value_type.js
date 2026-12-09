import { BaseStimulusValueType } from './base_value_type.js'

/** Stimulus's Number: a finite number (not NaN or Infinity, which Stimulus would read back as something else). */
export class NumberValueType extends BaseStimulusValueType {
  /** @returns {string} */
  get typeName () {
    return 'Number'
  }

  /** @returns {NumberConstructor} */
  get nativeType () {
    return Number
  }

  /** @returns {number} */
  emptyValue () {
    return 0
  }

  /**
   * @param {unknown} value
   * @returns {boolean}
   */
  matches (value) {
    return Number.isFinite(value)
  }

  /**
   * @param {number} value
   * @returns {string}
   */
  serialize (value) {
    return String(value)
  }
}
