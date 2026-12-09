import { BaseStimulusValueType } from './base_value_type.js'

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value))

/** Stimulus's Object: a plain object (not a Date, Map or array), written as JSON. */
export class ObjectValueType extends BaseStimulusValueType {
  /** @returns {string} */
  get typeName () {
    return 'Object'
  }

  /** @returns {ObjectConstructor} */
  get nativeType () {
    return Object
  }

  /** @returns {Record<string, unknown>} */
  emptyValue () {
    return {}
  }

  /**
   * @param {unknown} value
   * @returns {boolean}
   */
  matches (value) {
    return isPlainObject(value)
  }

  /**
   * @param {Record<string, unknown>} value
   * @returns {string}
   */
  serialize (value) {
    return JSON.stringify(value)
  }
}
