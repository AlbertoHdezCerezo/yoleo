/**
 * The attribute definitions, under short names for namespaced use: the
 * standards and rules each kind of attribute must follow (HTML, WAI-ARIA,
 * Stimulus), which the attributes (see ../index.js) enforce on what they
 * render.
 *
 * @example
 * import * as Definitions from './definitions/index.js'
 *
 * Definitions.Aria.for('busy').coerceValue(true, 'aria-busy') // 'true'
 * Definitions.Html.for('hidden').coerceValue(true, 'hidden')  // ''
 */
export { BaseAriaDefinition as Aria } from './aria_definitions.js'
export { BaseHtmlDefinition as Html } from './html_definitions.js'
export * as Stimulus from './stimulus/index.js'
