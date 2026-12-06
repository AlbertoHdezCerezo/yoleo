import { BaseDefinition, duplicatesIn, propertyDescriptorOf } from '../declarations/index.js'
import { ValidationError } from './errors.js'

/**
 * One rule of a model's own: an instance method named after the rule that
 * returns `false` when the model breaks it, and the attribute its error
 * points at.
 */
class ModelValidation {
  /** @type {string} */
  #rule
  /** @type {string | null} */
  #attribute

  /**
   * @param {string} rule the name of the rule, and of the model's method
   * @param {string | null} attribute `null` when the rule is about the whole model
   */
  constructor (rule, attribute) {
    this.#rule = rule
    this.#attribute = attribute
  }

  /** @returns {string} */
  get rule () {
    return this.#rule
  }

  /** @returns {string | null} */
  get attribute () {
    return this.#attribute
  }

  /**
   * @param {object} model
   * @returns {boolean} whether the model's method of the rule's name returns false
   */
  isBrokenBy (model) {
    return !model[this.#rule]()
  }
}

/**
 * Everything a model declares in its static block: its attributes, its
 * own validations and the store it lives in. The DSL (ModelDefinitionDsl)
 * writes it; the model reads it to set its values and to validate them.
 * `validate()` enforces the rules a definition must follow, once.
 *
 * @example
 * const definition = new ModelDefinition(Download)
 * definition.declareAttribute(new Attribute('name', String, { required: true }))
 * definition.declareValidations(['nameHasNoSlash'], { attribute: 'name' })
 * definition.errorsFor(download) // [ValidationError { attribute: 'name', rule: 'nameHasNoSlash' }]
 */
export class ModelDefinition extends BaseDefinition {
  /** @type {import('./attribute.js').Attribute[]} */
  #attributes = []
  /** @type {ModelValidation[]} */
  #validations = []
  /** @type {string | null} */
  #storeName = null

  /**
   * @param {Function} model the subclass the copy belongs to
   * @returns {ModelDefinition} a copy to add to without changing this one, not validated yet
   */
  copy (model) {
    const copy = new ModelDefinition(model)
    copy.#attributes = [...this.#attributes]
    copy.#validations = [...this.#validations]
    copy.#storeName = this.#storeName
    return copy
  }

  /** @param {import('./attribute.js').Attribute} attribute */
  declareAttribute (attribute) {
    this.#attributes.push(attribute)
  }

  /**
   * @param {string[]} rules instance methods of the model, each returning false when the model breaks its rule
   * @param {object} [options]
   * @param {string | null} [options.attribute] the attribute the errors point at; without it, the whole model
   */
  declareValidations (rules, { attribute = null } = {}) {
    this.#validations.push(...rules.map(rule => new ModelValidation(rule, attribute)))
  }

  /** @param {string} name the vault store the model's records live in */
  declareStore (name) {
    this.#storeName = name
  }

  /** @returns {string | null} the vault store the model's records live in; `null` for a model that is not stored */
  get storeName () {
    return this.#storeName
  }

  /** @returns {import('./attribute.js').Attribute[]} in declared order */
  get attributes () {
    return this.#attributes
  }

  /**
   * @param {string} name
   * @returns {boolean} whether the model declares an attribute of that name
   */
  declares (name) {
    return this.#attributes.some(attribute => attribute.name === name)
  }

  /**
   * Validates a model's values: each attribute's built-in rules in declared
   * order (`required`, `type`, `in`), then the model's own rules in declared
   * order. A rule pointing at an attribute that broke `required` is skipped.
   *
   * @param {object} model an instance of the model this definition belongs to
   * @returns {ValidationError[]} the rules broken, in that order
   */
  errorsFor (model) {
    const builtIn = this.#attributes.flatMap(attribute =>
      attribute.rulesBrokenBy(model[attribute.name]).map(rule => this.#errorFor(attribute.name, rule)))
    const blank = builtIn.filter(error => error.rule === 'required').map(error => error.attribute)
    const own = this.#validations
      .filter(validation => !blank.includes(validation.attribute))
      .filter(validation => validation.isBrokenBy(model))
      .map(validation => this.#errorFor(validation.attribute, validation.rule))

    return [...builtIn, ...own]
  }

  /**
   * The rules a model's declarations must follow; checked the first time the
   * model is built.
   *
   * @throws {import('../declarations/index.js').DeclarationError} naming the model and the declaration
   */
  validateDeclarations () {
    this.#attributeNamesMustBeUnique()
    this.#attributeDeclarationsMustBeValid()
    this.#validationsMustBeMethodsOfTheModel()
  }

  #attributeNamesMustBeUnique () {
    duplicatesIn(this.#attributes.map(attribute => attribute.name))
      .forEach(name => this.raiseDslDeclarationErrorWith(`attribute "${name}" is declared twice`))
  }

  #attributeDeclarationsMustBeValid () {
    this.#attributes.forEach(attribute => attribute.validateDeclaration(this))
  }

  #validationsMustBeMethodsOfTheModel () {
    // propertyDescriptorOf, so BaseModel's `errors` getter is never read on a prototype
    this.#validations
      .filter(({ rule }) => typeof propertyDescriptorOf(this.owner.prototype, rule)?.value !== 'function')
      .forEach(({ rule }) => this.raiseDslDeclarationErrorWith(`validation "${rule}" has no method of that name`))
  }

  #errorFor (attribute, rule) {
    return new ValidationError({ model: this.owner.name, attribute, rule })
  }
}
