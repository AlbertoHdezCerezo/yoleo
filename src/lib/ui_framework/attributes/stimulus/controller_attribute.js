import * as Definitions from '../definitions/index.js'
import { DataAttribute } from '../data_attribute.js'

/**
 * One controller of an element, rendered into `data-controller`. Several
 * controllers share the attribute, space-separated. The rules it follows
 * live in the controller definition.
 *
 * @example
 * new StimulusControllerAttribute('yo-ui--button')
 * // data-controller="yo-ui--button"
 */
export class StimulusControllerAttribute extends DataAttribute {
  /** @type {string} */
  #identifier

  /**
   * @param {string} identifier
   * @throws {import('../../errors.js').AttributeError} when the identifier is invalid
   */
  constructor (identifier) {
    super('controller')
    this.#identifier = Definitions.Stimulus.Controller.coerceValue(identifier, this.domAttributeName)
  }

  /** @returns {string} */
  get domAttributeValue () {
    return this.#identifier
  }

  /** @returns {boolean} */
  get acceptsMultipleValuesInSameAttribute () {
    return Definitions.Stimulus.Controller.acceptsMultipleValues
  }
}
