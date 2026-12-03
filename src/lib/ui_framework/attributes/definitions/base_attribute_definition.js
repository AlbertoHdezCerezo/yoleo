/**
 * What one kind of attribute accepts as its value, and how the value is
 * written in the DOM. A definition knows nothing about the attribute's name:
 * the attribute passes it in when it is needed for an error message.
 *
 * The attribute owns the name and `null` ("leave the attribute out"); the
 * definition owns everything else about the value. See BaseAriaDefinition and
 * BaseHtmlDefinition.
 */
export class BaseAttributeDefinition {
  /**
   * Whether the attribute is a list (of ids or tokens), so several attributes
   * with this name on one element join their values.
   *
   * @returns {boolean}
   */
  get acceptsMultipleValues () {
    return false
  }

  /**
   * @abstract
   * @param {unknown} value never null or undefined
   * @param {string} attributeName the attribute's DOM name, for error messages
   * @returns {string | null} the value as written in the DOM, or null to leave it out
   * @throws {import('../../errors.js').AttributeError} when the value is not one this definition accepts
   */
  coerceValue (value, attributeName) {
    throw new TypeError(`${this.constructor.name} must implement coerceValue(value, attributeName)`)
  }
}
