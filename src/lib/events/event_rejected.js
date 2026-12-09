import { BaseEvent } from './base_event.js'
import { ValidationError } from '../declarations/index.js'

/** The field holding the rules the rejected event broke. */
const VALIDATION_ERRORS = 'validationErrors'

/**
 * The reply to an event that did not validate: the rules it broke. Any event
 * can get it, so it comes with the library. It always replies to an event,
 * and lists at least one broken rule: otherwise it is not valid.
 *
 * Its `validationErrors` may be given as `ValidationError`s (the rejected
 * event's `errors`) or as what their `toObject()` returned, and are read as
 * `ValidationError`s. `payload` and `toMessage()` carry them as plain data:
 * an error's own fields do not survive a structured clone.
 *
 * @example
 * if (!start.validate()) {
 *   return new EventRejected({ validationErrors: start.errors }, { replyTo: start.eventId, sender: 'manager' })
 * }
 */
export class EventRejected extends BaseEvent {
  static {
    this.named('event.rejected')
    this.field(VALIDATION_ERRORS, Array, { required: true })
    this.validates('listsBrokenRules', 'repliesToAnEvent')
  }

  /**
   * As an event's, reading `validationErrors` as `ValidationError`s.
   *
   * @param {Record<string, unknown>} [fields]
   * @param {object} [context] see BaseEvent's
   */
  constructor (fields = {}, context = {}) {
    super(withValidationErrors(fields, ValidationError.fromObject), context)
  }

  /** @returns {Record<string, unknown>} the fields as plain data, `validationErrors` included */
  get payload () {
    return withValidationErrors(super.payload, error => error.toObject())
  }

  /**
   * It lists at least one broken rule; a list is the type rule's job, and a missing one `required`'s.
   *
   * @param {import('../declarations/validation_errors.js').ValidationErrors} errors
   */
  listsBrokenRules (errors) {
    if (Array.isArray(this.validationErrors) && this.validationErrors.length === 0) errors.add(VALIDATION_ERRORS, 'listsBrokenRules')
  }

  /**
   * It replies to an event.
   *
   * @param {import('../declarations/validation_errors.js').ValidationErrors} errors
   */
  repliesToAnEvent (errors) {
    if (this.replyTo === null) errors.add(null, 'repliesToAnEvent')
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
