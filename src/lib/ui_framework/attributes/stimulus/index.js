/**
 * The Stimulus data attributes of an element (controllers, actions,
 * targets, values and action params), under short names for namespaced
 * use. They build the `data-*` keys and values Stimulus reads; the rules
 * they must follow live in definitions/stimulus/.
 *
 * @example
 * import * as Attributes from '../lib/ui_framework/attributes/index.js'
 *
 * new Attributes.List([
 *   new Attributes.Stimulus.Controller('yo-ui--button'),
 *   new Attributes.Stimulus.Action({ event: 'click', identifier: 'yo-ui--button', method: 'press' }),
 *   new Attributes.Stimulus.Value('yo-ui--button', 'busy', false, Attributes.Stimulus.ValueTypes.Boolean)
 * ]).toObject()
 */
export { StimulusActionAttribute as Action } from './action_attribute.js'
export { StimulusControllerAttribute as Controller } from './controller_attribute.js'
export { StimulusActionParamAttribute as ActionParam } from './action_param_attribute.js'
export { StimulusTargetAttribute as Target } from './target_attribute.js'
export { StimulusValueAttribute as Value } from './value_attribute.js'
export { ValueTypes } from '../definitions/stimulus/index.js'
