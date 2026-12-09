import { AttributeError, IncompatibleValueError } from '../errors.js'

/**
 * One attribute of an HTML element, as it is written in the DOM: its name
 * and its value. Attributes are how the UI framework builds, combines and
 * renders the attributes of a tag, so components never write attribute
 * strings by hand.
 *
 * What an attribute must comply with (a standard's names, values and
 * syntax) is not decided here: it lives in the attribute's definition (see
 * definitions/), which the attribute asks to check and write its value.
 *
 * Subclasses implement the two getters `domAttributeName` and
 * `domAttributeValue`, write their value with `coerceWith(definition,
 * value)`, and raise an AttributeError from their constructor when a rule
 * is broken. Instances are immutable: keep the arguments in
 * private fields and expose them through getters.
 *
 * @example
 * class TitleAttribute extends BaseAttribute {
 *   #title
 *   constructor (title) { super(); this.#title = title }
 *   get domAttributeName () { return 'title' }
 *   get domAttributeValue () { return this.#title }
 * }
 */
export class BaseAttribute {
  /**
   * The attribute's name in the DOM, such as `aria-busy`.
   *
   * @abstract
   * @returns {string}
   */
  get domAttributeName () {
    throw new TypeError(`${this.constructor.name} must implement get domAttributeName()`)
  }

  /**
   * The attribute's value in the DOM, or `null` to leave the attribute out.
   *
   * @abstract
   * @returns {string | null}
   */
  get domAttributeValue () {
    throw new TypeError(`${this.constructor.name} must implement get domAttributeValue()`)
  }

  /**
   * Whether several attributes with this name join into one space-separated
   * value (`aria-describedby="hint error"`) instead of the last one
   * replacing the others.
   *
   * @returns {boolean}
   */
  get acceptsMultipleValuesInSameAttribute () {
    return false
  }

  /**
   * The value written for this attribute's name when an earlier attribute
   * with the same name left `previousValue`: this attribute's own value, or,
   * when it accepts multiple values, the earlier values followed by its own,
   * each once. A `null` value removes the earlier values.
   *
   * @param {string | null | undefined} previousValue
   * @returns {string | null}
   */
  combine (previousValue) {
    const value = this.domAttributeValue
    if (value === null || !this.acceptsMultipleValuesInSameAttribute) return value
    const values = `${previousValue ?? ''} ${value}`.split(/\s+/).filter(Boolean)
    return [...new Set(values)].join(' ')
  }

  /**
   * The value as the definition writes it in the DOM. A value the
   * definition refuses raises an AttributeError naming this attribute, with
   * the fields the definition gave (the value, or only the URL's scheme);
   * any other error passes through unchanged.
   *
   * @param {import('./definitions/base_attribute_definition.js').BaseAttributeDefinition} definition
   * @param {unknown} value never null or undefined
   * @returns {string | null} the value as written in the DOM, or null to leave it out
   * @throws {AttributeError} when the definition refuses the value
   */
  coerceWith (definition, value) {
    try {
      return definition.coerceValue(value)
    } catch (error) {
      if (!(error instanceof IncompatibleValueError)) throw error
      throw new AttributeError({
        ...error,
        message: `"${this.domAttributeName}": ${error.message}`,
        attribute: this.domAttributeName,
        cause: error
      })
    }
  }
}
