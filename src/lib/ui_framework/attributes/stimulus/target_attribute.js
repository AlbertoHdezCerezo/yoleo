import * as Definitions from '../definitions/index.js'
import { DataAttribute } from '../data_attribute.js'

/**
 * Marks an element as a controller target, rendered into
 * `data-<identifier>-target`. One element can be several targets of the
 * same controller (`data-yo-ui--disclosure-target="panel region"`). The
 * rules it follows live in the target definition.
 *
 * @example
 * new StimulusTargetAttribute('yo-ui--disclosure', 'panel')
 * // data-yo-ui--disclosure-target="panel"
 */
export class StimulusTargetAttribute extends DataAttribute {
  /** @type {string} */
  #name

  /**
   * @param {string} identifier the controller's identifier
   * @param {string} name the target's camelCase name
   * @throws {import('../../errors.js').AttributeError} when the identifier or name is invalid
   */
  constructor (identifier, name) {
    Definitions.Stimulus.Target.usesACompatibleIdentifier(identifier)
    Definitions.Stimulus.Target.usesACompatibleName(name, identifier)
    super(`${identifier}-target`)
    this.#name = Definitions.Stimulus.Target.coerceValue(name, this.domAttributeName)
  }

  /** @returns {string} */
  get domAttributeValue () {
    return this.#name
  }

  /** @returns {boolean} */
  get acceptsMultipleValuesInSameAttribute () {
    return Definitions.Stimulus.Target.acceptsMultipleValues
  }
}
