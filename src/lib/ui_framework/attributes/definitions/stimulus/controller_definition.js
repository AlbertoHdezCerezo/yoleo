import { BaseStimulusDefinition } from './base_stimulus_definition.js'

/**
 * Stimulus's rules for `data-controller`: valid controller identifiers,
 * several per element.
 */
class StimulusControllerDefinition extends BaseStimulusDefinition {
  /** @returns {boolean} */
  get acceptsMultipleValues () {
    return true
  }

  /**
   * @param {string} identifier
   * @returns {string} the identifier
   * @throws {import('../../../errors.js').AttributeError} when the identifier is invalid
   */
  coerceValue (identifier) {
    this.usesACompatibleIdentifier(identifier)
    return identifier
  }
}

export const controllerDefinition = new StimulusControllerDefinition()
