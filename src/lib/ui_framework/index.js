/**
 * What a component imports: the base class, lit-html's template tag and
 * helpers, and the Stimulus value types for `this.value(name, type)`.
 *
 * @example
 * import { BaseComponent, html, StimulusValueTypes } from '../../lib/ui_framework/index.js'
 */
export { BaseComponent } from './component/base_component.js'
export { html, nothing } from 'lit-html'
export { repeat } from 'lit-html/directives/repeat.js'
export { ValueTypes as StimulusValueTypes } from './attributes/definitions/stimulus/index.js'
