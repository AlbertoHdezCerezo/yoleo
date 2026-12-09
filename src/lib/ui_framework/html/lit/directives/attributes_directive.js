import { noChange } from 'lit-html'
import { Directive, directive } from 'lit-html/directive.js'

/**
 * Element directive that writes an attribute map onto the element it is
 * placed on: `<div ${setAttributes({ id: 'start', hidden: '' })}>`. A `null`
 * value leaves the attribute out, and an attribute this directive wrote on
 * the previous render that is missing or `null` now is removed. Like a lit
 * attribute binding, it writes only what changed since the previous render,
 * so a controller's runtime changes to an attribute survive a re-render that
 * does not change it. Attributes it did not write are left alone.
 *
 * Names and values are written as given: HtmlTag validates them first,
 * through the attribute classes.
 */
class AttributesDirective extends Directive {
  /** @type {Record<string, string>} the attributes written by the previous render */
  #previous = {}

  /**
   * @param {Record<string, string | null>} attributes
   * @returns {typeof noChange}
   */
  render (attributes) {
    return noChange
  }

  /**
   * @param {import('lit-html/directive.js').ElementPart} part
   * @param {[Record<string, string | null>]} args
   * @returns {typeof noChange}
   */
  update ({ element }, [attributes]) {
    this.#previous = writeChangedAttributes(element, this.#previous, attributes)
    return noChange
  }
}

/**
 * Writes onto `element` the attributes of `attributes` that changed since
 * `previous`, and removes the ones `previous` wrote that are now missing or
 * `null`. Attributes neither map names are left alone.
 *
 * @param {Element} element
 * @param {Record<string, string>} previous what the previous call wrote
 * @param {Record<string, string | null>} attributes
 * @returns {Record<string, string>} what this call wrote, the next call's `previous`
 */
export function writeChangedAttributes (element, previous, attributes) {
  const current = Object.fromEntries(Object.entries(attributes).filter(([, value]) => value !== null))
  Object.entries(current)
    .filter(([name, value]) => previous[name] !== value)
    .forEach(([name, value]) => element.setAttribute(name, value))
  Object.keys(previous)
    .filter(name => !Object.hasOwn(current, name))
    .forEach(name => element.removeAttribute(name))
  return current
}

export const setAttributes = directive(AttributesDirective)
