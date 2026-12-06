import { DeclarationError } from './errors.js'

/**
 * The parent of every definition whose declarations are checked: it knows
 * the class it belongs to (its owner), checks the declarations once, and
 * raises the `DeclarationError` naming the owner. A definition puts its own
 * checks in `validateDeclarations()`.
 *
 * @example
 * class StageDefinition extends BaseDefinition {
 *   #name = null
 *   declareName (name) { this.#name = name }
 *   validateDeclarations () {
 *     if (!this.#name) this.raiseDslDeclarationErrorWith('has no name')
 *   }
 * }
 *
 * new StageDefinition(CheckStage).validate() // DeclarationError { owner: 'CheckStage' }
 */
export class BaseDefinition {
  /** @type {Function} */
  #owner
  /** @type {boolean} */
  #validated = false

  /**
   * @param {Function} owner the class the definition belongs to
   */
  constructor (owner) {
    this.#owner = owner
  }

  /** @returns {Function} the class the definition belongs to */
  get owner () {
    return this.#owner
  }

  /**
   * The name a `DeclarationError` gives the owner: its class name. A
   * definition whose owner has a name that survives minification (a
   * component's identifier) overrides it.
   *
   * @returns {string}
   */
  get ownerName () {
    return this.#owner.name
  }

  /**
   * Checks the declarations. Only the first call that passes checks: the
   * owner's instances may call it each time one is built.
   *
   * @throws {DeclarationError} naming the owner and what is wrong
   */
  validate () {
    if (this.#validated) return

    this.validateDeclarations()
    this.#validated = true
  }

  /**
   * The definition's own checks, each raising with
   * `raiseDslDeclarationErrorWith`. Overridden by each definition; none by
   * default.
   *
   * @throws {DeclarationError}
   */
  validateDeclarations () {}

  /**
   * Raises the error for a declaration that breaks a rule, naming the owner
   * by its `ownerName`.
   * Public, so the parts of a definition (its fields, its rules) raise it too.
   *
   * @param {string} message what is wrong, without the owner's name
   * @param {object} [options]
   * @param {unknown} [options.cause] the error that revealed it, when another library found it
   * @returns {never}
   * @throws {DeclarationError}
   */
  raiseDslDeclarationErrorWith (message, { cause } = {}) {
    const owner = this.ownerName
    throw new DeclarationError({ message: `${owner}: ${message}`, owner, cause })
  }
}
