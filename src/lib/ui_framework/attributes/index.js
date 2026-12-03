/**
 * The attribute classes, under short names for namespaced use: the
 * attributes of an HTML element as they are written in the DOM, built,
 * combined (`List`) and rendered by the UI framework. The rules each kind
 * follows live in its definition (see definitions/index.js).
 *
 * @example
 * import * as Attributes from '../lib/ui_framework/attributes/index.js'
 *
 * new Attributes.List([
 *   new Attributes.Html('type', 'button'),
 *   new Attributes.Aria('busy', false),
 *   new Attributes.Data('section', 'downloads'),
 *   new Attributes.Stimulus.Controller('yo-ui--button')
 * ]).toObject()
 * // { type: 'button', 'aria-busy': 'false', 'data-section': 'downloads', 'data-controller': 'yo-ui--button' }
 */
export { AttributeList as List } from './attribute_list.js'
export { HtmlAttribute as Html } from './html_attribute.js'
export { AriaAttribute as Aria } from './aria_attribute.js'
export { DataAttribute as Data } from './data_attribute.js'
export * as Stimulus from './stimulus/index.js'
