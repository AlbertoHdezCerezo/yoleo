import { ProtocolError } from '../../errors.js'

/**
 * The rule that the result holds what was sent, for a write whose answer
 * echoes its input: otherwise the API did something else (SH-8).
 *
 * @example
 * this.validatesResultMatches('name', 'parentId')   // in an operation's static block
 *
 * @param {...string} keys the values the result must hold as they were sent
 * @returns {import('../operation_definition.js').ResultValidation}
 */
export function validatesResultMatches (...keys) {
  return {
    validate (result, input) {
      keys.forEach((key) => {
        if (result[key] !== input[key]) throw new ProtocolError(`graphql: unexpected answer (its ${key} is not the one sent)`)
      })
    }
  }
}
