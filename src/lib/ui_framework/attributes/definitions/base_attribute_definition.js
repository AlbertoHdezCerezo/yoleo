/**
 * The standards and rules one kind of HTML attribute must follow (HTML's
 * boolean attributes, WAI-ARIA's value types, Stimulus's descriptor
 * syntax…), enforced so that what we render complies with them. A
 * definition checks a value against its rules, raising an
 * IncompatibleValueError when one is broken, and writes the value the way
 * the standard expects it in the DOM.
 *
 * The attribute renders: it builds the name, handles `null` ("leave the
 * attribute out"), and turns a refused value into an AttributeError naming
 * itself (see BaseAttribute#coerceWith). The definition holds the rules and
 * never needs the attribute's name. See BaseHtmlDefinition, BaseAriaDefinition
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
   * @returns {string | null} the value as written in the DOM, or null to leave it out
   * @throws {import('../../errors.js').IncompatibleValueError} when the value is not one this definition accepts
   */
  coerceValue (value) {
    throw new TypeError(`${this.constructor.name} must implement coerceValue(value)`)
  }
}
