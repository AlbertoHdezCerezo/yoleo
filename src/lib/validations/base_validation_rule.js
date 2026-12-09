/**
 * The parent of every rule: a rule has a `name`, and a subclass says which
 * values keep it with `valueMatchesRuleConditions(value)`, answering a
 * boolean. A rule only checks: who the value belongs to and how a broken
 * rule is reported are its caller's to say.
 *
 * @example
 * class ShortRule extends BaseValidationRule {
 *   constructor () { super('short') }
 *   valueMatchesRuleConditions (value) { return value.length < 8 }
 * }
 *
 * new ShortRule().valueMatchesRuleConditions('a-very-long-name') // false
 */
export class BaseValidationRule {
  /** @type {string} */
  #name

  /** @param {string} name the rule's name, by which a broken rule is reported */
  constructor (name) {
    this.#name = name
  }

  /** @returns {string} the rule's name, by which a broken rule is reported */
  get name () {
    return this.#name
  }
}
