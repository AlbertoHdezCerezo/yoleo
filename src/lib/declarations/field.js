import { ValueRequiredRule } from '../validations/index.js'
import { ValidationError } from './validation_error.js'

/**
 * One instance's field: its declaration (shared by every instance of the
 * class) and the value this instance holds.
 *
 * @example
 * const field = Download.definition.fieldDeclarations[0].fieldOf(download)
 * field.errors() // [ValidationError { field: 'name', rule: 'required' }] when blank
 */
export class Field {
  /** @type {import('./field_declaration.js').FieldDeclaration} */
  #declaration
  /** @type {unknown} */
  #value

  /**
   * @param {import('./field_declaration.js').FieldDeclaration} declaration
   * @param {unknown} value the value the instance holds
   */
  constructor (declaration, value) {
    this.#declaration = declaration
    this.#value = value
  }

  /**
   * Applies the declaration's rules to the value: `required` alone when the
   * value breaks it, since the others could only repeat that it is blank;
   * otherwise `type` and `in`, in that order.
   *
   * @returns {ValidationError[]} the rules the value breaks, in order
   */
  errors () {
    const broken = this.#declaration.rules.filter(rule => !rule.valueMatchesRuleConditions(this.#value))
    const blank = broken.filter(rule => rule instanceof ValueRequiredRule)

    return (blank.length > 0 ? blank : broken).map(rule => new ValidationError({ field: this.#declaration.name, rule: rule.name }))
  }
}
