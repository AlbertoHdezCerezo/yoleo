import { BaseValidationRule } from '../base_validation_rule.js'
import { isMissing } from '../support.js'

/**
 * A value must be one of a list (an enum). A value that is not there
 * (`null` or `undefined`) is allowed: whether it must be is
 * `ValueRequiredRule`'s job.
 *
 * @example
 * const status = new ValueIncludedInSetRule(['queued', 'running'])
 * status.valueMatchesRuleConditions('running') // true
 * status.valueMatchesRuleConditions('paused')  // false
 */
export class ValueIncludedInSetRule extends BaseValidationRule {
  /** @type {unknown[]} */
  #allowed

  /** @param {unknown[]} allowed the only values allowed */
  constructor (allowed) {
    super('in')
    this.#allowed = allowed
  }

  /**
   * @param {unknown} value
   * @returns {boolean}
   */
  valueMatchesRuleConditions (value) {
    return isMissing(value) || this.#allowed.includes(value)
  }
}
