import { ComponentSlot } from './component_slot.js'
import { Slot } from './slot.js'

/**
 * One slot a component declares (`rendersOne`, `rendersMany`), which turns
 * what a caller passes into what the template reads as `this.slots.<name>`.
 *
 * @example
 * const tooltip = new SlotDeclaration('tooltip', { component: Tooltip })
 * tooltip.instantiate('Up to 100 MB') // a ComponentSlot rendering Tooltip
 */
export class SlotDeclaration {
  /** @type {string} */
  #name
  /** @type {boolean} */
  #many
  /** @type {boolean} */
  #required
  /** @type {Function | undefined} */
  #component

  /**
   * @param {string} name
   * @param {{ many?: boolean, required?: boolean, component?: Function }} [options] `many` for a repeated
   *   part (`rendersMany`); `component`, the component the slot is typed to
   */
  constructor (name, { many = false, required = false, component } = {}) {
    this.#name = name
    this.#many = many
    this.#required = required
    this.#component = component
  }

  /** @returns {string} */
  get name () {
    return this.#name
  }

  /** @returns {boolean} a repeated part (`rendersMany`) rather than one (`rendersOne`) */
  get many () {
    return this.#many
  }

  /** @returns {boolean} */
  get required () {
    return this.#required
  }

  /** @returns {Function | undefined} the component the slot is typed to */
  get component () {
    return this.#component
  }

  /**
   * @param {unknown} options what the caller passed for the slot, `undefined` when nothing; for `many`, an array
   * @returns {Slot | Slot[]} a ComponentSlot when typed, a Slot otherwise; for `many`, one per part (`[]` when
   *   nothing was passed)
   */
  instantiate (options) {
    if (this.#many) return (options ?? []).map(part => this.#slotOf(part))
    return this.#slotOf(options)
  }

  /**
   * @param {unknown} content
   * @returns {Slot}
   */
  #slotOf (content) {
    return this.#component ? new ComponentSlot(this.#component, content) : new Slot(content)
  }
}
