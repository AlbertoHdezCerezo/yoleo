/**
 * The rules of Stimulus's data attributes, under short names for
 * namespaced use. Stimulus never reports a malformed attribute, so these
 * definitions refuse anything it would not read as intended (see
 * BaseStimulusDefinition).
 *
 * @example
 * import * as Definitions from '../index.js'
 *
 * Definitions.Stimulus.Controller.coerceValue('yo-ui--button') // 'yo-ui--button'
 */
export { actionDefinition as Action } from './action_definition.js'
export { controllerDefinition as Controller } from './controller_definition.js'
export { actionParamDefinition as ActionParam } from './action_param_definition.js'
export { targetDefinition as Target } from './target_definition.js'
export { StimulusValueTypes as ValueTypes } from './value_definitions.js'
