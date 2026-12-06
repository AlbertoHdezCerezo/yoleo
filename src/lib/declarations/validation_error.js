import { DeclarationsError } from './errors.js'

/**
 * A rule an instance's values break (a model's, an event's), found when it
 * is validated and kept, never thrown. The message names the owner, the
 * field and the rule, never the value, which may be the user's (SE-5).
 * `toObject()` gives its plain form, for crossing between the extension's
 * contexts, and `ValidationError.fromObject()` builds it back.
 *
 * @example
 * const error = new ValidationError({ owner: 'Download', field: 'name', rule: 'nameHasNoSlash' })
 * error.message    // 'Download name: nameHasNoSlash'
 * error.toObject() // { owner: 'Download', field: 'name', rule: 'nameHasNoSlash' }
 */
export class ValidationError extends DeclarationsError {
  /**
   * @param {object} options
   * @param {string} options.owner the name of the class whose instance broke the rule
   * @param {string | null} [options.field] the field the error is attached to; `null` when it is about the whole instance
   * @param {string} options.rule the rule broken: `'required'`, `'type'`, `'in'` or one of the owner's own
   */
  constructor ({ owner, field = null, rule }) {
    super(field === null ? `${owner}: ${rule}` : `${owner} ${field}: ${rule}`)
    /** @type {string} */
    this.owner = owner
    /** @type {string | null} */
    this.field = field
    /** @type {string} */
    this.rule = rule
  }

  /**
   * @param {{ owner: string, field: string | null, rule: string }} object what `toObject()` returned
   * @returns {ValidationError}
   */
  static fromObject ({ owner, field, rule }) {
    return new ValidationError({ owner, field, rule })
  }

  /** @returns {{ owner: string, field: string | null, rule: string }} the error as a plain object */
  toObject () {
    return { owner: this.owner, field: this.field, rule: this.rule }
  }
}
ValidationError.prototype.name = 'ValidationError'
