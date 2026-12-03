/**
 * The HTML layer, under short names for namespaced use: one element (`Tag`),
 * its classes (`ClassList`), and the lit-html directives that render it
 * (`LitDirectives`).
 *
 * @example
 * import * as Html from '../lib/ui_framework/html/index.js'
 *
 * Html.Tag.from({ tag: 'button', classes: 'tw:yo-button', attributes: { type: 'button' } })
 *   .merge({ classes: { 'tw:w-full': true } })
 *   .render('Download')
 */
export { HtmlTag as Tag } from './html_tag.js'
export { ClassList } from './class_list.js'
export * as LitDirectives from './lit_directives/index.js'
