import { AttributeError, describe } from '../../../errors.js'
import { BaseAttributeDefinition } from '../base_attribute_definition.js'

/**
 * A Stimulus controller identifier: lower case letters and digits, starting
 * with a letter, "-" between words and "--" between namespace parts
 * (`yo-ui--button`).
 */
export const IDENTIFIER = /^[a-z][a-z0-9]*(?:--?[a-z0-9]+)*$/

// Targets, values and params: `panel`, `downloadId`.
const CAMEL_CASE_NAME = /^[a-z][a-zA-Z0-9]*$/

/**
 * The rules one kind of Stimulus data attribute must follow. Stimulus never
 * reports a malformed attribute: a mistyped action never runs, an unknown
 * key filter or option is ignored, a value of the wrong type reads back as
 * something else. Those mistakes are silent and hard to trace, so every
 * rule here raises an error instead.
 *
 * Every Stimulus attribute names a controller identifier, checked by
 * `usesACompatibleIdentifier`; targets, values and action params also have
 * a camelCase name, checked by `usesACompatibleName`. Both raise an
 * AttributeError. Each definition checks and writes its value in
 * `coerceValue`, raising an IncompatibleValueError for a value it refuses.
 */
export class BaseStimulusDefinition extends BaseAttributeDefinition {
  /**
   * @param {string} identifier the controller identifier the attribute names
   * @throws {AttributeError} when the identifier breaks Stimulus's rules
   */
  usesACompatibleIdentifier (identifier) {
    if (IDENTIFIER.test(identifier ?? '')) return
    throw new AttributeError({
      message: `Stimulus identifier ${describe(identifier)} must be lower case words joined by "-", with "--" between namespaces`,
      attribute: identifier
    })
  }

  /**
   * @param {string} name a target, value or action param name
   * @param {string} identifier the controller the name belongs to, for the error message
   * @throws {AttributeError} when the name is not camelCase
   */
  usesACompatibleName (name, identifier) {
    if (CAMEL_CASE_NAME.test(name ?? '')) return
    throw new AttributeError({
      message: `Stimulus name ${describe(name)} on ${identifier} must be camelCase, starting with a lower case letter`,
      attribute: name
    })
  }
}
