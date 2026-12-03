import * as Definitions from './definitions/index.js'
import { BaseAttribute } from './base_attribute.js'

/**
 * One WAI-ARIA 1.2 state or property, keyed with or without the `aria-`
 * prefix and in any case (`busy`, `aria-busy` and `aria-Busy` are the same
 * attribute); the name is written in lower case. Its definition
 * (see definitions/aria_definitions.js) says which values it accepts; `null` or
 * `undefined` leaves the attribute out.
 *
 * Id lists (`describedby`, `labelledby`, `controls`, `owns`, `flowto`) and
 * the token list `relevant` take an array or a space-separated string, and
 * accept multiple values in the same attribute: two `describedby` attributes
 * on one element are written as `aria-describedby="hint error"`.
 *
 * Whether an attribute is allowed on a given role is not checked here; the
 * accessibility checks on the rendered stories catch that. `role` itself is
 * an HtmlAttribute.
 *
 * @example
 * new AriaAttribute('busy', true).domAttributeValue                     // 'true'
 * new AriaAttribute('aria-current', 'page').domAttributeName             // 'aria-current'
 * new AriaAttribute('describedby', ['hint', 'error']).domAttributeValue // 'hint error'
 */
export class AriaAttribute extends BaseAttribute {
  /** @type {string} */
  #key
  /** @type {Definitions.Aria} */
  #definition
  /** @type {string | null} the value as written in the DOM */
  #value

  /**
   * @param {string} key the attribute name, with or without `aria-`, in any case: `busy`, `aria-busy`, `describedBy`
   * @param {unknown} value a value the attribute's definition accepts
   * @throws {import('../errors.js').AttributeError} when the key is not a supported ARIA attribute or its definition refuses the value
   */
  constructor (key, value) {
    super()
    this.#key = key.toLowerCase().replace(/^aria-/, '')
    this.#definition = Definitions.Aria.for(this.#key)
    this.#value = value === null || value === undefined
      ? null
      : this.#definition.coerceValue(value, this.domAttributeName)
  }

  /** @returns {string} */
  get domAttributeName () {
    return `aria-${this.#key}`
  }

  /** @returns {string | null} */
  get domAttributeValue () {
    return this.#value
  }

  /** @returns {boolean} true for id lists and token lists */
  get acceptsMultipleValuesInSameAttribute () {
    return this.#definition.acceptsMultipleValues
  }
}
