import { nothing } from 'lit-html'

/**
 * A slot a caller filled, or left empty, with text or a template: what a
 * template reads as `this.slots.<name>` for a slot not typed to a component.
 * A template places it with `.render()`.
 *
 * @example
 * // Button: this.rendersOne('default')
 * html`<span>${this.slots.default.render()}</span>`
 * this.slots.default.hasContent ? … : nothing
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
  get hasContent () {
    return this.#content != null && this.#content !== nothing
  }

  /** @returns {unknown} the content, or lit's `nothing` when empty */
  render () {
    return this.hasContent ? this.#content : nothing
  }
}
