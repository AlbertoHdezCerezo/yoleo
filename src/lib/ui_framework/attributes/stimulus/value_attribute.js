import { DataAttribute } from '../data_attribute.js'

/**
 * A controller value, rendered into `data-<identifier>-<name>-value`. Its
 * type (one of `StimulusValueTypes`) is the definition that checks it and
 * writes it the way Stimulus reads it back.
 *
 * @example
 * new StimulusValueAttribute('yo-ui--button', 'busy', false, StimulusValueTypes.Boolean)
 * // data-yo-ui--button-busy-value="false"
 */
export class StimulusValueAttribute extends DataAttribute {
  /** @type {string} */
  #value

  /**
   * @param {string} identifier the controller's identifier
   * @param {string} name the value's camelCase name
   * @param {unknown} value must match `type`
   * @param {import('../definitions/stimulus/value_types.js').StimulusValueType} type
   *   one of `StimulusValueTypes`, which defines the values it accepts
   * @throws {import('../../errors.js').AttributeError} when the identifier, name or value is invalid
   */
  constructor (identifier, name, value, type) {
    type.usesACompatibleIdentifier(identifier)
    type.usesACompatibleName(name, identifier)
    super(`${identifier}-${name}-value`)
    this.#value = type.coerceValue(value, this.domAttributeName)
  }

  /** @returns {string} */
  get domAttributeValue () {
    return this.#value
  }
}
