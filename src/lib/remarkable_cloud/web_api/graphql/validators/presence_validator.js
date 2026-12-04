import { BaseValidator } from './base_validator.js'

/**
 * That an input value is not empty, for a value the API would answer with a
 * generic server error.
 *
 * @example
 * this.validatesPresenceOf('name')   // in an operation's static block
 */
export class PresenceValidator extends BaseValidator {
  /**
   * @param {string} key the input value it checks (`'name'`)
   */
  constructor (key) {
    super()
    /** @type {string} */
    this.key = key
  }

  /**
   * @param {import('../run_context.js').RunContext} context
   * @returns {string | undefined}
   */
  validate (context) {
    if (!context.input[this.key]) return `${this.key} must not be empty`
  }
}
