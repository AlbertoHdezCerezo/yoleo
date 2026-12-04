import { notImplemented } from '../../../base_api/errors.js'

/** Validators that run before the operation is sent: a failure is the caller's mistake, and nothing is sent. */
export const BEFORE_OPERATION_STARTS = 'beforeOperationStarts'

/** Validators that run once the endpoint has answered: a failure means the server did something else (SH-8). */
export const AFTER_OPERATION_ENDS = 'afterOperationEnds'

/**
 * The base class of every validator an operation declares. A validator is
 * built with its options (what the rule is), and checks one run of the
 * operation with `validate(context)` (what is being checked): it returns what
 * is wrong, or nothing, and never throws. The operation turns a failure into
 * the error its moment means (see `GraphqlOperation.validate`).
 *
 * @example
 * export class PresenceValidator extends BaseValidator {
 *   constructor (key) { super(); this.key = key }
 *
 *   validate (context) {
 *     if (!context.input[this.key]) return `${this.key} must not be empty`
 *   }
 * }
 */
export class BaseValidator {
  /** @type {BEFORE_OPERATION_STARTS | AFTER_OPERATION_ENDS} when it runs */
  static on = BEFORE_OPERATION_STARTS

  /**
   * @param {import('../run_context.js').RunContext} context the run being checked
   * @returns {Promise<string | undefined> | string | undefined} what is wrong, or nothing; never a
   *   name or a value other than an id (SE-5)
   */
  validate (context) {
    throw notImplemented(this, 'validate()')
  }
}
