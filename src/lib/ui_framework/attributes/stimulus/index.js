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
export { StimulusAction as Action } from './action.js'
export { StimulusController as Controller } from './controller.js'
export { StimulusActionParam as ActionParam } from './action_param.js'
export { StimulusTarget as Target } from './target.js'
export { StimulusValue as Value } from './value.js'
export { ValueTypes } from '../definitions/stimulus/index.js'
