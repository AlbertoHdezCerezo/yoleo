import { BaseValidationRule } from '../base_validation_rule.js'

/**
 * What a custom rule's method reports into: the caller's collector of
 * errors (the declarations library's `ValidationErrors`).
 *
 * @typedef {object} ErrorCollector
 * @property {(field: string | null, rule: string) => void} add reports a broken rule, about a field or, with `null`, the whole instance
 */

/**
 * A rule of a class's own (a model's, an event's), named after an instance
 * method of the class. Unlike a value rule it checks the whole instance:
 * `run` calls the method with an error collector, and the method reports
 * each rule the instance breaks, deciding which field it is about. It is
 * built with the method's name, which is the rule's.
 *
 * @example
 * // nameHasNoSlash (errors) { if (this.name?.includes('/')) errors.add('name', 'nameHasNoSlash') }
 * const rule = new CustomRule('nameHasNoSlash')
 * rule.name                  // 'nameHasNoSlash'
 * rule.run(download, errors) // errors.add('name', 'nameHasNoSlash') when the name has a slash
 */
export class CustomRule extends BaseValidationRule {
  /**
   * @param {object} subject an instance of the class
   * @param {ErrorCollector} errors what the method reports into
   * @returns {void | Promise<void>} what the method returns: a promise for an async one
   */
  run (subject, errors) {
    return subject[this.name](errors)
  }
}
