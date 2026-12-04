import { BaseAttribute } from './base_attribute.js'
import * as Definitions from './definitions/index.js'

// SVG attribute names in lower case → their case-sensitive name: an <svg> ignores `viewbox`.
const SVG_CAMEL_CASE = new Map([['viewbox', 'viewBox']])

/**
 * A plain HTML attribute (`type`, `href`, `role`, `disabled`, …). The name is
 * written in lower case, except the SVG names that are case-sensitive
 * (`viewBox`); its definition (see definitions/html_definitions.js) checks it
 * and writes the value: boolean attributes present or absent, URL attributes
 * (`href`, `src`, `action`, `formaction`) only with a safe scheme, every other
 * attribute as text; `srcdoc` is refused. `null` or `undefined` leaves the attribute out.
 *
 * @example
 * new HtmlAttribute('type', 'button').domAttributeValue  // 'button'
 * new HtmlAttribute('hidden', true).domAttributeValue    // ''
 * new HtmlAttribute('disabled', false).domAttributeValue // null (left out)
 */
export class HtmlAttribute extends BaseAttribute {
  /** @type {string} */
  #name
  /** @type {string | null} the value as written in the DOM */
  #value

  /**
   * @param {string} name
   * @param {unknown} value
   * @throws {import('../errors.js').AttributeError} when the name is invalid or belongs to another kind of attribute
   */
  constructor (name, value) {
    super()
    const lowerCaseName = name.toLowerCase()
    this.#name = SVG_CAMEL_CASE.get(lowerCaseName) ?? lowerCaseName
    const definition = Definitions.Html.for(lowerCaseName)
    this.#value = value === null || value === undefined
      ? null
      : definition.coerceValue(value, lowerCaseName)
  }

  /** @returns {string} */
  get domAttributeName () {
    return this.#name
  }

  /** @returns {string | null} */
  get domAttributeValue () {
    return this.#value
  }
}
