import * as Definitions from '../definitions/index.js'
import { DataAttribute } from '../data_attribute.js'

/**
 * One action of an element, rendered into `data-action`. Several actions
 * share the attribute, space-separated in the order added, which is the
 * order Stimulus runs them for the same event. The rules it follows live in
 * the action definition.
 *
 * @example
 * new StimulusActionAttribute({ event: 'keydown.enter', identifier: 'yo-ui--menu', method: 'choose', options: ['prevent'] })
 * // data-action="keydown.enter->yo-ui--menu#choose:prevent"
 */
export class StimulusActionAttribute extends DataAttribute {
  /** @type {string} */
  #descriptor

  /**
   * @param {object} descriptor
   * @param {string} descriptor.event
   * @param {'window' | 'document'} [descriptor.target]
   * @param {string} descriptor.identifier the controller's identifier
   * @param {string} descriptor.method
   * @param {string[]} [descriptor.options]
   * @throws {import('../../errors.js').AttributeError} when any part breaks Stimulus's rules
   */
  constructor ({ event, target, identifier, method, options = [] }) {
    super('action')
    this.#descriptor = Definitions.Stimulus.Action.coerceValue(
      { event, target, identifier, method, options },
      this.domAttributeName
    )
  }

  /** @returns {string} */
  get domAttributeValue () {
    return this.#descriptor
  }

  /** @returns {boolean} */
  get acceptsMultipleValuesInSameAttribute () {
    return Definitions.Stimulus.Action.acceptsMultipleValues
  }
}
