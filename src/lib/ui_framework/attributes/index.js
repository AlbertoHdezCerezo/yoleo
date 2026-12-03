/**
 * The attribute classes, under short names for namespaced use.
 *
 * @example
 * import * as Attributes from '../lib/ui_framework/attributes/index.js'
 *
 * new Attributes.List([
 *   new Attributes.Html('type', 'button'),
 *   new Attributes.Aria('busy', false),
 *   new Attributes.Data('section', 'downloads')
 * ]).toObject()
 * // { type: 'button', 'aria-busy': 'false', 'data-section': 'downloads' }
 */
export { AttributeList as List } from './attribute_list.js'
export { HtmlAttribute as Html } from './html_attribute.js'
export { AriaAttribute as Aria } from './aria_attribute.js'
export { DataAttribute as Data } from './data_attribute.js'
