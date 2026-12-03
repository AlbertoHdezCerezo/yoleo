/**
 * One attribute of one element: its name and its value as they are written
 * in the DOM.
 *
 * Subclasses check their arguments in their constructor (throwing an
 * AttributeError when they are invalid) and implement the two getters
 * `domAttributeName` and `domAttributeValue`. Instances are immutable: keep
 * the arguments in private fields and expose them through getters.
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
}
