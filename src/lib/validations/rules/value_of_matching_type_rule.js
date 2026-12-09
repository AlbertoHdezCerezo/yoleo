import { BaseValidationRule } from '../base_validation_rule.js'
import { isMissing } from '../support.js'

/**
 * The types a value can be checked against. Times are ISO 8601 strings.
 *
 * @typedef {StringConstructor | NumberConstructor | BooleanConstructor | ArrayConstructor | ObjectConstructor} ValueType
 */

// Only what survives a round trip through the vault: no NaN or Infinity, no class instances.
const VALUE_IS_OF_TYPE = new Map([
  [String, value => typeof value === 'string'],
  [Number, value => Number.isFinite(value)],
  [Boolean, value => typeof value === 'boolean'],
  [Array, value => Array.isArray(value)],
  [Object, value => isPlainObject(value)]
])

/**
 * A value must be of a type, as it survives the vault: a finite number, a
 * plain object. A value that is not there (`null` or `undefined`) is
 * allowed: whether it must be is `ValueRequiredRule`'s job.
 *
 * @example
 * new ValueOfMatchingTypeRule(Number).valueMatchesRuleConditions(3)          // true
 * new ValueOfMatchingTypeRule(Number).valueMatchesRuleConditions(Number.NaN) // false
 * new ValueOfMatchingTypeRule(Number).valueMatchesRuleConditions(null)       // true
 */
export class ValueOfMatchingTypeRule extends BaseValidationRule {
  /** @type {ValueType[]} the types a rule can check */
  static TYPES = [...VALUE_IS_OF_TYPE.keys()]

  /** @type {ValueType} */
  #type

  /** @param {ValueType} type one of `ValueOfMatchingTypeRule.TYPES` */
  constructor (type) {
    super('type')
    this.#type = type
  }

  /**
   * @param {unknown} value
   * @returns {boolean}
   */
  valueMatchesRuleConditions (value) {
    return isMissing(value) || VALUE_IS_OF_TYPE.get(this.#type)(value)
  }
}

/**
 * A plain object, from any realm (an extension context, a test's VM): its
 * prototype is `Object.prototype` or `null`. Arrays, dates and class
 * instances are not.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
function isPlainObject (value) {
  if (typeof value !== 'object' || value === null) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === null || Object.getPrototypeOf(prototype) === null
}
