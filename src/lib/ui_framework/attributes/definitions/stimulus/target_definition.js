import { BaseStimulusDefinition } from './base_stimulus_definition.js'

/**
 * Stimulus's rules for `data-<identifier>-target`: camelCase target names
 * (checked by `usesACompatibleName`, like value and action param names),
 * several per element.
 */
class StimulusTargetDefinition extends BaseStimulusDefinition {
  /** @returns {boolean} */
  get acceptsMultipleValues () {
    return true
  }

  /**
   * @param {string} name the target's camelCase name
   * @returns {string} the name
   */
  coerceValue (name) {
    return name
  }
}

export const targetDefinition = new StimulusTargetDefinition()
