import * as Definitions from '../definitions/index.js'
import { DataAttribute } from '../data_attribute.js'

/**
 * An action param, rendered into `data-<identifier>-<name>-param` and read
 * by Stimulus into `event.params`. The rules it follows live in the action
 * param definition.
 *
 * @example
 * new StimulusActionParamAttribute('yo-downloads--list', 'id', 'd-42')
 * // data-yo-downloads--list-id-param="d-42"
 */
export class StimulusActionParamAttribute extends DataAttribute {
  /** @type {string} */
  #value

  /**
   * @param {string} identifier the controller's identifier
   * @param {string} name the action param's camelCase name
   * @param {string | number | boolean | unknown[] | Record<string, unknown>} value
   * @throws {import('../../errors.js').AttributeError} when the identifier, name or value is invalid
   */
  constructor (identifier, name, value) {
    Definitions.Stimulus.ActionParam.usesACompatibleIdentifier(identifier)
    Definitions.Stimulus.ActionParam.usesACompatibleName(name, identifier)
    super(`${identifier}-${name}-param`)
    this.#value = Definitions.Stimulus.ActionParam.coerceValue(value, this.domAttributeName)
  }

  /** @returns {string} */
  get domAttributeValue () {
    return this.#value
  }
}
