/**
 * The attributes of one element, in order. Immutable: `merge` returns a new
 * list.
 *
 * `toObject()` combines them into the map written on the element:
 * - for the same `domAttributeName`, the last attribute wins;
 * - attributes that accept multiple values in the same attribute join their
 *   values instead (`aria-describedby="hint error"`), each value once;
 * - an attribute whose value is `null` removes that name, joined values
 *   included, and is written as `null` ("leave out").
 *
 * @example
 * new AttributeList([new HtmlAttribute('type', 'button'), new AriaAttribute('describedby', 'hint')])
 *   .merge([new AriaAttribute('describedby', 'error'), new HtmlAttribute('type', null)])
 *   .toObject()
 * // { type: null, 'aria-describedby': 'hint error' }
 */
export class AttributeList {
  /** @type {readonly import('./base_attribute.js').BaseAttribute[]} */
  #attributes

  /**
   * @param {Iterable<import('./base_attribute.js').BaseAttribute>} [attributes]
   */
  constructor (attributes = []) {
    this.#attributes = Object.freeze([...attributes])
  }

  /**
   * Returns a new list with `attributes` after this list's own.
   *
   * @param {Iterable<import('./base_attribute.js').BaseAttribute>} attributes another list or an array
   * @returns {AttributeList}
   */
  merge (attributes) {
    return new AttributeList([...this.#attributes, ...attributes])
  }

  /** @returns {Iterator<import('./base_attribute.js').BaseAttribute>} the attributes, in order */
  [Symbol.iterator] () {
    return this.#attributes[Symbol.iterator]()
  }

  /** @returns {Record<string, string | null>} attribute name → value, or null to leave it out */
  toObject () {
    return this.#attributes.reduce(
      (object, attribute) => Object.assign(object, {
        [attribute.domAttributeName]: attribute.combine(object[attribute.domAttributeName])
      }),
      {}
    )
  }
}
