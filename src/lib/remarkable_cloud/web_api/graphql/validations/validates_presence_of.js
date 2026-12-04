import { BaseApi } from '../../../base_api/base_api.js'

/**
 * The rule that an input value is not empty, for a value the API would
 * answer with a generic server error.
 *
 * @example
 * validations: [validatesPresenceOf('name')]
 *
 * @param {string} key the input value it checks (`'name'`)
 * @returns {import('../operation.js').InputValidation}
 */
export function validatesPresenceOf (key) {
  return {
    validate (input) {
      if (!input[key]) throw new BaseApi.ArgumentError(`${key} must not be empty`)
    }
  }
}
