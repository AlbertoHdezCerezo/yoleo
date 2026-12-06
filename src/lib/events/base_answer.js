import { extend } from '../declarations/index.js'
import { BaseEvent } from './base_event.js'
import { ValidationError } from './errors.js'
import { AnswerDefinitionDsl } from './mixins/answer_definition_dsl.js'

/** The reason of a `failed` answer: something went wrong in YoLeo itself. */
const INTERNAL_REASON = 'INTERNAL'

/** The field of an `invalid` answer holding the rules its trigger broke. */
const VALIDATION_ERRORS = 'validationErrors'

/**
 * The event a manager answers its trigger with: one outcome and the fields
 * that outcome carries. Its `static {}` block declares its name and its
 * outcomes, with AnswerDefinitionDsl on top of an event's DSL. Every answer
 * also has `invalid`, carrying the rules its trigger broke in
 * `validationErrors`, and `failed`, carrying a `reason`. See
 * docs/design/events.md.
 *
 * @example
 * class StartDownloadAnswer extends BaseAnswer {
 *   static {
 *     this.named('downloads.start.answer')
 *     this.outcome('started', { download: [Object, { required: true }] })
 *     this.outcome('noAccount')
 *   }
 * }
 *
 * const answer = new StartDownloadAnswer({ outcome: 'noAccount' }, { requestId: 'r1', sender: 'manager' })
 * answer.is('noAccount') // true
 */
export class BaseAnswer extends BaseEvent {
  static {
    extend(this, AnswerDefinitionDsl)
    this.outcome('invalid', { [VALIDATION_ERRORS]: [Array, { required: true }] })
    this.outcome('failed', { reason: [String, { required: true, in: [INTERNAL_REASON] }] })
  }

  /**
   * As an event's; an `invalid` answer's `validationErrors` may be given as
   * `ValidationError`s or as what their `toObject()` returned, and are read
   * as `ValidationError`s.
   *
   * @param {Record<string, unknown>} [fields]
   * @param {object} [context] see BaseEvent's
   */
  constructor (fields = {}, context = {}) {
    super(withValidationErrors(fields, ValidationError.fromObject), context)
  }

  /** @returns {Record<string, unknown>} the outcome and its fields as plain data, `validationErrors` included */
  get payload () {
    return withValidationErrors(super.payload, error => error.toObject())
  }

  /**
   * @param {string} outcome
   * @returns {boolean} whether the answer has that outcome
   */
  is (outcome) {
    return this.outcome === outcome
  }
}

/**
 * @param {Record<string, unknown>} values
 * @param {(error: object) => object} convert
 * @returns {Record<string, unknown>} the values with each of their `validationErrors` converted
 */
function withValidationErrors (values, convert) {
  // A message may carry anything there: leave it for the type rule to report
  if (!Array.isArray(values[VALIDATION_ERRORS])) return values
  return { ...values, [VALIDATION_ERRORS]: values[VALIDATION_ERRORS].map(convert) }
}
