import { nothing } from 'lit-html'
import { ArgumentError } from '../../errors.js'

/**
 * A slot a caller filled, or left empty, with text or a template: what a
 * template reads as `this.slots.<name>` for a slot not typed to a component.
 * A template places it with `.render()`; placed as is, it raises.
 *
 * @example
 * // Button: this.rendersOne('default')
 * html`<span>${this.slots.default.render()}</span>`
 * this.slots.default.filled ? … : nothing
 */
export class Slot {
  /** @type {unknown} */
  #content

  /** @param {unknown} content what the caller passed, `undefined` when nothing */
  constructor (content) {
    this.#content = content
  }

  /**
   * @returns {boolean} whether the caller passed something; lit's `nothing` is nothing, so a parent passing on
   *   its own empty slot (`slots: { default: this.slots.title.render() }`) leaves the child's empty too
   */
  get filled () {
    return this.#content != null && this.#content !== nothing
  }

  /** @returns {unknown} the content, or lit's `nothing` when empty */
  render () {
    return this.filled ? this.#content : nothing
  }

  /**
   * A template that places the slot as is would show "[object Object]".
   *
   * @throws {ArgumentError} always
   */
  toString () {
    throw new ArgumentError({ message: 'a slot is placed with .render(), not as is' })
  }
}
