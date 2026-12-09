/**
 * A rule an instance's values break (a model's, an event's), found when it
 * is validated and kept, never thrown, so it is a plain value rather than
 * an `Error`. It names the field and the rule, never the value, which may
 * be the user's (SE-5). `toObject()` gives its plain form, for crossing
 * between the extension's contexts, and `ValidationError.fromObject()`
 * builds it back.
 *
 * @example
 * const error = new ValidationError({ field: 'name', rule: 'nameHasNoSlash' })
 * error.rule       // 'nameHasNoSlash'
 * error.toObject() // { field: 'name', rule: 'nameHasNoSlash' }
 */
export class ValidationError {
  /** @type {string | null} */
  #field
  /** @type {string} */
  #rule

  /**
   * @param {object} options
   * @param {string | null} [options.field] the field the error is attached to; `null` when it is about the whole instance
   * @param {string} options.rule the rule broken: `'required'`, `'type'`, `'in'` or one of the class's own
   */
  constructor ({ field = null, rule }) {
    this.#field = field
    this.#rule = rule
  }

  /**
   * @param {{ field: string | null, rule: string }} object what `toObject()` returned
   * @returns {ValidationError}
   */
  static fromObject ({ field, rule }) {
    return new ValidationError({ field, rule })
  }

  /** @returns {string | null} the field the error is attached to; `null` when it is about the whole instance */
  get field () {
    return this.#field
  }

  /** @returns {string} the rule broken */
  get rule () {
    return this.#rule
  }

  /** @returns {{ field: string | null, rule: string }} the error as a plain object */
  toObject () {
    return { field: this.#field, rule: this.#rule }
  }
}
