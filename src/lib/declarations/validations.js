import { CustomRule } from '../validations/index.js'
import { propertyDescriptorOf } from './support.js'
import { ValidationErrors } from './validation_errors.js'

/**
 * A class's own validations, in declared order: its `CustomRule`s (the validations library's), each an
 * instance method that reports the rules the instance breaks into the
 * `ValidationErrors` it is given. A method decides which field an error is
 * about, and guards a field that may be blank itself.
 *
 * @example
 * const validations = new Validations()
 * validations.declare(['nameHasNoSlash'])
 * validations.errorsFor(download)            // [ValidationError { field: 'name', rule: 'nameHasNoSlash' }]
 * await validations.awaitErrorsFor(download) // the same, async methods included
 */
export class Validations {
  /** @type {CustomRule[]} */
  #rules = []

  /** @param {string[]} methodNames instance methods of the owner, each taking a `ValidationErrors` */
  declare (methodNames) {
    this.#rules.push(...methodNames.map(methodName => new CustomRule(methodName)))
  }

  /** @returns {Validations} a copy to add to without changing this one */
  copy () {
    const copy = new Validations()
    copy.#rules = [...this.#rules]
    return copy
  }

  /**
   * Validates the declarations: each validation is an instance method of the
   * definition's owner, its own or inherited.
   *
   * @param {import('./base_definition.js').BaseDefinition} definition the definition declaring them, which raises the error
   * @throws {import('./errors.js').DeclarationError} naming the owner and the validation
   */
  validateDeclarations (definition) {
    // propertyDescriptorOf, so a getter of the owner (a model's `errors`) is never read on its prototype
    this.#rules
      .map(({ name }) => name)
      .filter(name => typeof propertyDescriptorOf(definition.owner.prototype, name)?.value !== 'function')
      .forEach(name => definition.raiseDslDeclarationErrorWith(`validation "${name}" has no method of that name`))
  }

  /**
   * Runs each validation on an instance, in declared order. An async method
   * is not awaited, so what it reports after its first `await` is lost: a
   * class with one uses `awaitErrorsFor`.
   *
   * @param {object} subject an instance of the owner
   * @returns {import('./validation_error.js').ValidationError[]} what the validations reported, in declared order
   */
  errorsFor (subject) {
    return this.#rules.flatMap(rule => {
      const errors = new ValidationErrors()
      rule.run(subject, errors)
      return errors.all
    })
  }

  /**
   * Runs each validation on an instance as `errorsFor` does, awaiting each,
   * so a validation may read the vault. They run together; their errors
   * keep the declared order.
   *
   * @param {object} subject an instance of the owner
   * @returns {Promise<import('./validation_error.js').ValidationError[]>} what the validations reported, in declared order
   */
  async awaitErrorsFor (subject) {
    const reported = this.#rules.map(() => new ValidationErrors())
    await Promise.all(this.#rules.map((rule, index) => rule.run(subject, reported[index])))
    return reported.flatMap(errors => errors.all)
  }
}
