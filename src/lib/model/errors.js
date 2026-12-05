/**
 * Base class of the errors the model library raises; a model's wrong
 * declarations raise the declarations library's DeclarationError instead.
 *
 * @example
 * try {
 *   new Download({ lnik: 'https://example.com/a.pdf' })
 * } catch (error) {
 *   error instanceof ModelError // true
 * }
 */
export class ModelError extends Error {}
// Set on the prototype rather than read from the constructor, so the names
// survive minification.
ModelError.prototype.name = 'ModelError'

/** A caller passes a model something it does not declare. */
export class ArgumentError extends ModelError {}
ArgumentError.prototype.name = 'ArgumentError'

/**
 * A rule a model's values break, found by `validate()` and kept in its
 * `errors`; never thrown. The message names the model, the attribute and the
 * rule, never the value, which may be the user's (SE-5).
 *
 * @example
 * new ValidationError({ model: 'Download', attribute: 'name', rule: 'nameHasNoSlash' }).message
 * // 'Download name: nameHasNoSlash'
 */
export class ValidationError extends ModelError {
  /**
   * @param {object} options
   * @param {string} options.model the name of the model the values belong to
   * @param {string | null} [options.attribute] the attribute the error is attached to; `null` when it is about the whole model
   * @param {string} options.rule the rule broken: `'required'`, `'type'`, `'in'` or one of the model's own
   */
  constructor ({ model, attribute = null, rule }) {
    super(attribute === null ? `${model}: ${rule}` : `${model} ${attribute}: ${rule}`)
    /** @type {string} */
    this.model = model
    /** @type {string | null} */
    this.attribute = attribute
    /** @type {string} */
    this.rule = rule
  }

  /**
   * Builds the error back from what `toObject()` returned, on the other side
   * of the browser.
   *
   * @param {{ model: string, attribute: string | null, rule: string }} object
   * @returns {ValidationError}
   */
  static fromObject ({ model, attribute, rule }) {
    return new ValidationError({ model, attribute, rule })
  }

  /**
   * @returns {{ model: string, attribute: string | null, rule: string }} the error as plain data, to cross the
   *   browser: an error's own fields do not survive a structured clone
   */
  toObject () {
    return { model: this.model, attribute: this.attribute, rule: this.rule }
  }
}
ValidationError.prototype.name = 'ValidationError'

/**
 * A model is asked to read or write the vault when it cannot: no database
 * is set, it declares no store, or it was destroyed and is saved again.
 */
export class PersistenceError extends ModelError {}
PersistenceError.prototype.name = 'PersistenceError'
