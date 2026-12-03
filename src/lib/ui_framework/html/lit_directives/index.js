/**
 * The lit-html directives HtmlTag renders an element with. They write what
 * they are given without checking it: the attribute classes check names and
 * values first, so components go through HtmlTag rather than using these
 * directly.
 *
 * @example
 * import * as Html from '../lib/ui_framework/html/index.js'
 *
 * html`<div ${Html.LitDirectives.setAttributes({ id: 'start' })} ${Html.LitDirectives.setProperties({ yoRenderArguments })}></div>`
 */
export { setAttributes } from './attributes_directive.js'
export { setProperties } from './properties_directive.js'
