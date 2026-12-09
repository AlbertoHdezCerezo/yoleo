import { BaseDefinition, Fields, ValidationRules } from '../declarations/index.js'

/**
 * Everything a model declares in its static block: its attributes (the
 * declarations library's fields), its own validation rules and the store it
 * lives in. The DSL (ModelDefinitionDsl) writes it; the model reads it to set
 * its values and to validate them. `validate()` enforces the rules a
 * definition must follow, once.
 *
 * @example
 * const definition = new ModelDefinition(Download)
 * definition.fields.declare(new Field('name', String, { required: true }))
 * definition.validationRules.declare(['nameHasNoSlash'], { field: 'name' })
 * await definition.errorsFor(download) // [ValidationError { owner: 'Download', field: 'name', rule: 'nameHasNoSlash' }]
 */
export class ModelDefinition extends BaseDefinition {
  /** @type {Fields} */
  #fields = new Fields()
  /** @type {ValidationRules} */
  #validationRules = new ValidationRules()
  /** @type {string | null} */
  #storeName = null

  /**
   * @param {Function} model the subclass the copy belongs to
   * @returns {ModelDefinition} a copy to add to without changing this one, not validated yet
   */
  copy (model) {
    const copy = new ModelDefinition(model)
    copy.#fields = this.#fields.copy()
    copy.#validationRules = this.#validationRules.copy()
    copy.#storeName = this.#storeName
    return copy
  }

  /** @param {string} name the vault store the model's records live in */
  declareStore (name) {
    this.#storeName = name
  }

  /** @returns {string | null} the vault store the model's records live in; `null` for a model that is not stored */
  get storeName () {
    return this.#storeName
  }

  /** @returns {Fields} the model's attributes, in declared order */
  get fields () {
    return this.#fields
  }

  /** @returns {ValidationRules} the model's own rules, in declared order */
  get validationRules () {
    return this.#validationRules
  }

  /**
   * Validates a model's values: each attribute's built-in rules, then the
   * model's own rules, awaited, so a rule may be an async method (see
   * `ValidationRules#awaitErrorsFor`).
   *
   * @param {object} model an instance of the model this definition belongs to
   * @returns {Promise<import('../declarations/index.js').ValidationError[]>} the rules broken, in order
   */
  async errorsFor (model) {
    return this.#validationRules.awaitErrorsFor(model, { fields: this.#fields, owner: this.ownerName })
  }

  /**
   * The rules a model's declarations must follow, its attributes first, then
   * its own rules; checked the first time the model is built.
   *
   * @throws {import('../declarations/index.js').DeclarationError} naming the model and the declaration
   */
  validateDeclarations () {
    this.#fields.validateDeclarations(this)
    this.#validationRules.validateDeclarations(this)
  }
}
