import { noChange } from 'lit-html'
import { Directive, directive } from 'lit-html/directive.js'
import { AttributeError } from '../../errors.js'

/**
 * Element directive that sets JS properties on the element it is placed on,
 * as a lit property binding does: `<div ${setProperties({ yoRenderArguments })}>`. A
 * property is set when its value changed since the previous render; it is
 * never written as an attribute. As with lit's property bindings, a property
 * left out of the next render stays on the element (unlike setAttributes,
 * which removes attributes that went away).
 *
 * Properties carry a component's own data (`yoRenderArguments`). A built-in DOM
 * property (`href`, `onclick`, `hidden`, the markup setters, …) is refused:
 * set directly, it would skip the checks the attribute classes make.
 */
class PropertiesDirective extends Directive {
  /** @type {Record<string, unknown>} the values set by the previous render */
  #previous = {}

  /**
   * @param {Record<string, unknown>} properties
   * @returns {typeof noChange}
   */
  render (properties) {
    return noChange
  }

  /**
   * @param {import('lit-html/directive.js').ElementPart} part
   * @param {[Record<string, unknown>]} args
   * @returns {typeof noChange}
   * @throws {AttributeError} when a property is a built-in property of the element
   */
  update ({ element }, [properties]) {
    const entries = Object.entries(properties)
    entries.forEach(([name]) => refuseBuiltIn(element, name))
    entries
      .filter(([name, value]) => !Object.hasOwn(this.#previous, name) || !Object.is(this.#previous[name], value))
      .forEach(([name, value]) => { element[name] = value })
    this.#previous = properties
    return noChange
  }
}

/**
 * @param {Element} element
 * @param {string} name
 * @throws {AttributeError} when `name` is defined by the element's prototype chain
 */
function refuseBuiltIn (element, name) {
  if (name in Object.getPrototypeOf(element)) {
    throw new AttributeError({
      message: `"${name}" is a built-in property of <${element.localName}> and cannot be set; use an attribute`,
      property: name,
      tag: element.localName
    })
  }
}

export const setProperties = directive(PropertiesDirective)
