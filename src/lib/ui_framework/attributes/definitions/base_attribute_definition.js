/**
 * The standards and rules one kind of HTML attribute must follow (HTML's
 * boolean attributes, WAI-ARIA's value types, Stimulus's descriptor
 * syntax…), enforced so that what we render complies with them. A
 * definition checks a value against its rules, raising an AttributeError
 * when one is broken, and writes the value the way the standard expects it
 * in the DOM.
 *
 * The attribute renders: it builds the name and handles `null` ("leave the
 * attribute out"), and passes the name in for error messages. The
 * definition holds the rules. See BaseHtmlDefinition, BaseAriaDefinition
 * and BaseStimulusDefinition.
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
