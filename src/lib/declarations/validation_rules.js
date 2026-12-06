import { BUILT_IN_RULES } from './field.js'
import { propertyDescriptorOf } from './support.js'
import { ValidationError } from './validation_error.js'
import { ValidationRule } from './validation_rule.js'

/**
 * The rules of its own a definition declares, in declared order, and the
 * validation of an instance against them and against its fields' built-in
 * rules.
 *
 * @example
 * const rules = new ValidationRules()
 * rules.declare(['nameHasNoSlash'], { field: 'name' })
 * rules.errorsFor(download, { fields, owner: 'Download' })
 * // [ValidationError { owner: 'Download', field: 'name', rule: 'nameHasNoSlash' }]
 */
export class ValidationRules {
  /** @type {ValidationRule[]} */
  #rules = []

  /**
   * @param {string[]} names instance methods of the owner, each returning false when the instance breaks its rule
   * @param {object} [options]
   * @param {string | null} [options.field] the field the errors point at; without it, the whole instance
   */
  declare (names, { field = null } = {}) {
    this.#rules.push(...names.map(name => new ValidationRule(name, field)))
  }

  /** @returns {ValidationRules} a copy to add to without changing this one */
  copy () {
    const copy = new ValidationRules()
    copy.#rules = [...this.#rules]
    return copy
  }

  /**
   * Validates the declarations: each rule is an instance method of the
   * definition's owner, its own or inherited.
   *
   * @param {import('./base_definition.js').BaseDefinition} definition the definition declaring them, which raises the error
   * @throws {import('./errors.js').DeclarationError} naming the owner and the rule
   */
  validateDeclarations (definition) {
    // propertyDescriptorOf, so a getter of the owner (a model's `errors`) is never read on its prototype
    this.#rules
      .filter(({ name }) => typeof propertyDescriptorOf(definition.owner.prototype, name)?.value !== 'function')
      .forEach(({ name }) => definition.raiseDslDeclarationErrorWith(`validation "${name}" has no method of that name`))
  }

  /**
   * Validates an instance: each field's built-in rules, field by field in
   * declared order (`required`, `type`, `in`), then the rules of its own in
   * declared order. A rule pointing at a field that broke `required` is
   * skipped: it can rely on the field being there.
   *
   * @param {object} subject an instance of the definition's owner, its fields read as `subject.<name>`
   * @param {object} options
   * @param {import('./fields.js').Fields} options.fields the fields the owner declares
   * @param {string} options.owner the owner's name, for the errors
   * @returns {ValidationError[]} the rules broken, in that order
   */
  errorsFor (subject, { fields, owner }) {
    const builtIn = fields.all.flatMap(field =>
      field.rulesBrokenBy(subject[field.name]).map(rule => new ValidationError({ owner, field: field.name, rule })))
    const blank = builtIn.filter(error => error.rule === BUILT_IN_RULES.required).map(error => error.field)
    const own = this.#rules
      .filter(rule => !blank.includes(rule.field))
      .filter(rule => rule.isBrokenBy(subject))
      .map(rule => new ValidationError({ owner, field: rule.field, rule: rule.name }))

    return [...builtIn, ...own]
  }
}
