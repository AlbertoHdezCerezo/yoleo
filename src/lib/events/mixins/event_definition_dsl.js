import { definitionDsl } from '../../declarations/index.js'
import { Attribute } from '../../model/index.js'
import { EventDefinition } from '../definition.js'

/**
 * The DSL, as a mixin of static members for an event class: the
 * declarations an event makes in its `static {}` block, each written into the
 * class's definition (`this.definition`). BaseEvent extends itself with it.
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
export const EventDefinitionDsl = definitionDsl(EventDefinition, {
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
   * and options as a model attribute.
   *
   * @param {string} name
   * @param {import('../../model/attribute.js').AttributeType} type
   * @param {object} [options]
   * @param {boolean} [options.required] whether `null`, `undefined` and `''` break it
   * @param {unknown} [options.default] the value it starts with, or a function returning a fresh one each time;
   *   without it, `null`, or `[]` for `Array` and `{}` for `Object`
   * @param {unknown[]} [options.in] the only values allowed (an enum)
   */
  field (name, type, options) {
    this.definition.declareField(new Attribute(name, type, options))
  },

  /**
   * Declares rules of the event's own, each an instance method named after
   * the rule that returns false when the event breaks it.
   *
   * @example
   * this.validates('percentOnlyWhileRunning', { field: 'percent' })
   *
   * @param {...(string | { field?: string })} rules the rules' names, then, optionally, the field their errors
   *   point at; without it, the errors are about the whole event
   */
  validates (...rules) {
    const options = typeof rules.at(-1) === 'object' ? rules.pop() : {}
    this.definition.declareValidations(rules, options)
  }
})
