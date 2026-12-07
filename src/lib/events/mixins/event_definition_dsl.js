import { definitionDsl, Field, ValidationsDsl } from '../../declarations/index.js'
import { EventDefinition } from '../definition.js'

/**
 * The DSL, as a mixin of static members for an event class: the
 * declarations an event makes in its `static {}` block, each written into the
 * class's definition (`this.definition`). `validates` comes from the
 * declarations library's ValidationsDsl. BaseEvent extends itself with it.
 *
 * @example
 * class DownloadChanged extends BaseEvent {
 *   static {
 *     this.named('download.changed')
 *     this.field('status', String, { required: true })
 *     this.field('percent', Number)
 *     this.validates('percentOnlyWhileRunning', { field: 'percent' })
 *   }
 *
 *   percentOnlyWhileRunning () { return this.percent === null || this.status.startsWith('running:') }
 * }
 */
export const EventDefinitionDsl = definitionDsl(EventDefinition, ValidationsDsl, {
  /**
   * The name pages and managers subscribe to (`'download.changed'`).
   * Required, and unique across YoLeo.
   *
   * @param {string} name
   */
  named (name) {
    this.definition.declareName(name)
  },

  /**
   * Declares one payload field, read as `event.<name>`, with the same types
   * and options as a model attribute (the declarations library's Field).
   *
   * @param {string} name
   * @param {import('../../declarations/field.js').FieldType} type
   * @param {object} [options]
   * @param {boolean} [options.required] whether `null`, `undefined` and `''` break it
   * @param {unknown} [options.default] the value it starts with, or a function returning a fresh one each time;
   *   without it, `null`, or `[]` for `Array` and `{}` for `Object`
   * @param {unknown[]} [options.in] the only values allowed (an enum)
   * @param {(value: unknown) => unknown} [options.normalize] turns the value the event is built with into the one
   *   it carries; never called with `null` or `undefined`
   */
  field (name, type, options) {
    this.definition.fields.declare(new Field(name, type, options))
  }
})
