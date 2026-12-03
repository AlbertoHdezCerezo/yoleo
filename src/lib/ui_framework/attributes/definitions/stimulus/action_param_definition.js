import { AttributeError, describe } from '../../../errors.js'
import { BaseStimulusDefinition } from './base_stimulus_definition.js'
import { StimulusValueTypes } from './value_definitions.js'

const readsAsJSON = (text) => {
  try {
    JSON.parse(text)
    return true
  } catch {
    return false
  }
}

/**
 * Stimulus's rules for `data-<identifier>-<name>-param`: an action param,
 * read by Stimulus into `event.params`. Stimulus reads an action param as
 * JSON when it parses and as text otherwise, so text that would parse as
 * something else (`"42"`, `"true"`) is written JSON-quoted.
 */
class StimulusActionParamDefinition extends BaseStimulusDefinition {
  /**
   * @param {string | number | boolean | unknown[] | Record<string, unknown>} value
   * @param {string} attributeName
   * @returns {string} the text Stimulus reads back as the value
   * @throws {AttributeError} when Stimulus cannot read the value back
   */
  coerceValue (value, attributeName) {
    this.#isAValueStimulusReadsBack(value, attributeName)
    return typeof value === 'string' && !readsAsJSON(value) ? value : JSON.stringify(value)
  }

  #isAValueStimulusReadsBack (value, attributeName) {
    if (Object.values(StimulusValueTypes).some((type) => type.isOfType(value))) return
    throw new AttributeError({
      message: `"${attributeName}" expects a string, number, boolean, array or plain object, got ${describe(value)}`,
      attribute: attributeName,
      value
    })
  }
}

export const actionParamDefinition = new StimulusActionParamDefinition()
