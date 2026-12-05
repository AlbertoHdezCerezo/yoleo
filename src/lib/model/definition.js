import { DeclarationError, ValidationError } from './errors.js'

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
 * own validations and the store it lives in. The DSL on BaseModel writes it; the model reads it to set
 * its values and to validate them. `validate()` enforces the rules a
 * definition must follow.
 *
 * @example
 * const definition = new ModelDefinition(Download)
 * definition.declareAttribute(new Attribute('name', String, { required: true }))
 * definition.declareValidations(['nameHasNoSlash'], { attribute: 'name' })
 * definition.errorsFor(download) // [ValidationError { attribute: 'name', rule: 'nameHasNoSlash' }]
 */
export class ModelDefinition {
  /** @type {{ name: string, prototype: object }} the model class this definition belongs to */
  #model
  /** @type {import('./attribute.js').Attribute[]} */
  #attributes = []
  /** @type {ModelValidation[]} */
  #validations = []
  /** @type {string | null} */
  #storeName = null
  /** @type {boolean} */
  #validated = false

  /**
   * @param {{ name: string, prototype: object }} model the model class this definition belongs to
   */
  constructor (model) {
    this.#model = model
  }

  /**
   * @param {{ name: string, prototype: object }} model the subclass the copy belongs to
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
   * Validates the definition against the rules a definition must follow.
   * Only the first call checks: a model calls it each time it is built.
   *
   * @throws {DeclarationError} naming the model and the declaration
   */
  validate () {
    if (this.#validated) return

    this.#attributeNamesMustBeUnique()
    this.#attributeDeclarationsMustBeValid()
    this.#validationsMustBeMethodsOfTheModel()
    this.#validated = true
  }

  #attributeNamesMustBeUnique () {
    const names = this.#attributes.map(attribute => attribute.name)
    names
      .filter((name, index) => names.indexOf(name) !== index)
      .forEach(name => this.#fail(`attribute "${name}" is declared twice`))
  }

  #attributeDeclarationsMustBeValid () {
    this.#attributes.forEach(attribute => attribute.validateDeclaration(this.#model.name))
  }

  #validationsMustBeMethodsOfTheModel () {
    this.#validations
      .filter(({ rule }) => typeof propertyDescriptorOf(this.#model.prototype, rule)?.value !== 'function')
      .forEach(({ rule }) => this.#fail(`validation "${rule}" has no method of that name`))
  }

  #errorFor (attribute, rule) {
    return new ValidationError({ model: this.#model.name, attribute, rule })
  }

  #fail (message) {
    throw new DeclarationError(`${this.#model.name}: ${message}`)
  }
}

/**
 * Looks a property up the prototype chain without reading it, so a getter
 * (BaseModel's `errors`) is never called on a prototype.
 *
 * @param {object | null} object
 * @param {string} name
 * @returns {PropertyDescriptor | undefined}
 */
function propertyDescriptorOf (object, name) {
  if (object === null) return undefined
  return Object.getOwnPropertyDescriptor(object, name) ?? propertyDescriptorOf(Object.getPrototypeOf(object), name)
}
