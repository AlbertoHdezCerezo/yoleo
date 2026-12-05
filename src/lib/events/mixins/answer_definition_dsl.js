import { Attribute } from '../../model/index.js'
import { Outcome } from '../definition.js'

/**
 * The fields an outcome carries, each `[type, options]`.
 *
 * @typedef {Record<string, [import('../../model/attribute.js').AttributeType, object?]>} OutcomeFields
 */

/**
 * What an answer declares on top of an event: its outcomes. A plain mixin,
 * not built with `definitionDsl`: it writes into the EventDefinition an
 * answer inherits from BaseEvent. BaseAnswer extends itself with it.
 *
 * @example
 * class StartDownloadAnswer extends BaseAnswer {
 *   static {
 *     this.named('downloads.start.answer')
 *     this.outcome('started', { download: [Object, { required: true }] })
 *     this.outcome('noAccount')
 *   }
 * }
 */
export const AnswerDefinitionDsl = {
  /**
   * Declares one possible outcome of the answer, read as `answer.outcome`,
   * and the fields it carries.
   *
   * @param {string} name
   * @param {OutcomeFields} [fields] field name → `[type, options]`, the same as `this.field`'s
   */
  outcome (name, fields = {}) {
    const declared = Object.entries(fields).map(([field, [type, options]]) => new Attribute(field, type, options))
    this.definition.declareOutcome(new Outcome(name, declared))
  }
}
