/**
 * One rule of a class's own: an instance method named after the rule that
 * returns `false` when the instance breaks it, and the field its error
 * points at.
 *
 * @example
 * const rule = new ValidationRule('nameHasNoSlash', 'name')
 * rule.isBrokenBy(download)            // whether download.nameHasNoSlash() returns false
 * await rule.awaitIsBrokenBy(download) // the same, for a method that may return a promise
 */
export class ValidationRule {
  /** @type {string} */
  #name
  /** @type {string | null} */
  #field

  /**
   * @param {string} name the name of the rule, and of the instance method
   * @param {string | null} field the field its error points at; `null` when the rule is about the whole instance
   */
  constructor (name, field) {
    this.#name = name
    this.#field = field
  }

  /** @returns {string} */
  get name () {
    return this.#name
  }

  /** @returns {string | null} */
  get field () {
    return this.#field
  }

  /**
   * @param {object} subject an instance of the class that declares the rule
   * @returns {boolean} whether its method of the rule's name returns false
   */
  isBrokenBy (subject) {
    return !subject[this.#name]()
  }

  /**
   * @param {object} subject an instance of the class that declares the rule
   * @returns {Promise<boolean>} whether its method of the rule's name returns false, or a promise of false
   */
  async awaitIsBrokenBy (subject) {
    return !(await subject[this.#name]())
  }
}
