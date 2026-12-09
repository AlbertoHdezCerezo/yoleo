import { BaseValidationRule } from '../base_validation_rule.js'
import { isMissing } from '../support.js'

/**
 * A value must be there: `null`, `undefined` and `''` break it.
 *
 * @example
 * new ValueRequiredRule().valueMatchesRuleConditions('a.pdf') // true
 * new ValueRequiredRule().valueMatchesRuleConditions('')      // false
 */
export class ValueRequiredRule extends BaseValidationRule {
  constructor () {
    super('required')
  }

  /**
   * @param {unknown} value
   * @returns {boolean}
   */
  valueMatchesRuleConditions (value) {
    return !isMissing(value) && value !== ''
  }
}
