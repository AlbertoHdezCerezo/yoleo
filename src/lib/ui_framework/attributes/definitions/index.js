/**
 * The attribute definitions, under short names for namespaced use. A
 * definition says what values one kind of attribute accepts and how they
 * are written in the DOM; the attributes (see ../index.js) own the names.
 *
 * @example
 * import * as Definitions from './definitions/index.js'
 *
 * Definitions.Aria.for('busy').coerceValue(true, 'aria-busy') // 'true'
 * Definitions.Html.for('hidden').coerceValue(true, 'hidden')  // ''
 */
export { BaseAriaDefinition as Aria } from './aria_definitions.js'
export { BaseHtmlDefinition as Html } from './html_definitions.js'
