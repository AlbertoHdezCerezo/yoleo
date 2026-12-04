import { AFTER_OPERATION_ENDS, BaseValidator } from './base_validator.js'

/**
 * That the result holds input values as they were sent, for a write whose
 * answer echoes its input: otherwise the API did something else (SH-8).
 *
 * @example
 * this.validatesResultMatches('name', 'parentId')   // in an operation's static block
 */
export class ResultMatchesValidator extends BaseValidator {
  static on = AFTER_OPERATION_ENDS

  /**
   * @param {...string} keys the input values the result must hold as they were sent
   */
  constructor (...keys) {
    super()
    /** @type {string[]} */
    this.keys = keys
  }

  /**
   * @param {import('../run_context.js').RunContext} context
   * @returns {string | undefined}
   */
  validate (context) {
    const key = this.keys.find((key) => context.result[key] !== context.input[key])
    if (key) return `unexpected answer (its ${key} is not the one sent)`
  }
}
