/**
 * What a library that validates imports: the rules. A value rule only
 * checks a value; a custom rule runs a method of the class, which reports
 * what it breaks. Whose value it is and what a broken rule becomes are the
 * caller's. See docs/design/validations.md.
 *
 * @example
 * import { ValueRequiredRule, ValueOfMatchingTypeRule } from '../validations/index.js'
 */
export { BaseValidationRule } from './base_validation_rule.js'
export { ValueRequiredRule } from './rules/value_required_rule.js'
export { ValueOfMatchingTypeRule } from './rules/value_of_matching_type_rule.js'
export { ValueIncludedInSetRule } from './rules/value_included_in_set_rule.js'
export { CustomRule } from './rules/custom_rule.js'
