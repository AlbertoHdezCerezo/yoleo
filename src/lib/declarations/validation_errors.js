import { ValidationError } from './validation_error.js'

/**
 * What a class's own validation method reports into: each rule the
 * instance breaks, with the field it is about.
 *
 * @example
 * nameHasNoSlash (errors) {
 *   if (this.name?.includes('/')) errors.add('name', 'nameHasNoSlash')
 * }
 */
export class ValidationErrors {
  /** @type {ValidationError[]} */
  #errors = []

  /**
   * @param {string | null} field the field the error is attached to; `null` when it is about the whole instance
   * @param {string} rule the rule broken, by the name the UI words it with
   */
  add (field, rule) {
    this.#errors.push(new ValidationError({ field, rule }))
  }

  /** @returns {ValidationError[]} the errors added, in order */
  get all () {
    return this.#errors
  }
}
