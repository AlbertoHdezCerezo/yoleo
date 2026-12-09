import { BaseDefinition, duplicatesIn, Fields, ValidationRules } from '../declarations/index.js'

/**
 * Everything a model declares in its static block: its attributes (the
 * declarations library's fields), its own validation rules, the store it
 * lives in, its callbacks and the events it publishes. The DSL
 * (ModelDefinitionDsl) writes it; the model reads it to set its values, to
 * validate them and to run its callbacks. `validate()` enforces the rules a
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
  /** @type {Array<import('./callback_declaration.js').CallbackDeclaration | import('./event_declaration.js').EventDeclaration>} in declared order */
  #callbackDeclarations = []
  /** @type {import('./event_declaration.js').EventDeclaration[]} in declared order */
  #eventDeclarations = []
  /** @type {Readonly<Record<string, typeof import('../events/index.js').BaseEvent>> | null} built the first time they are read */
  #events = null

  /**
   * @param {Function} model the subclass the copy belongs to
   * @returns {ModelDefinition} a copy to add to without changing this one, not validated yet
   */
  copy (model) {
    const copy = new ModelDefinition(model)
    copy.#fields = this.#fields.copy()
    copy.#validationRules = this.#validationRules.copy()
    copy.#storeName = this.#storeName
    copy.#callbackDeclarations = [...this.#callbackDeclarations]
    copy.#eventDeclarations = [...this.#eventDeclarations]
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

  /** @param {import('./callback_declaration.js').CallbackDeclaration} callback */
  declareCallback (callback) {
    this.#callbackDeclarations.push(callback)
  }

  /**
   * Declares an event, which is also an after-callback: it is published in
   * declared order with the other callbacks of its moment.
   *
   * @param {import('./event_declaration.js').EventDeclaration} event
   */
  declareEvent (event) {
    this.#eventDeclarations.push(event)
    this.#callbackDeclarations.push(event)
  }

  /**
   * @param {string} moment one of `CALLBACK_MOMENTS`
   * @returns {Array<import('./callback_declaration.js').CallbackDeclaration | import('./event_declaration.js').EventDeclaration>}
   *   the callbacks run at that moment, events included, in declared order
   */
  callbackDeclarationsFor (moment) {
    return this.#callbackDeclarations.filter(callback => callback.moment === moment)
  }

  /** @returns {import('./event_declaration.js').EventDeclaration[]} the events the model publishes, in declared order */
  get eventDeclarations () {
    return this.#eventDeclarations
  }

  /**
   * The events the model publishes, by name, built the first time they are
   * read, once the declarations are checked.
   *
   * @returns {Readonly<Record<string, typeof import('../events/index.js').BaseEvent>>}
   * @throws {import('../declarations/index.js').DeclarationError} when the model's declarations are wrong
   */
  get events () {
    this.validate()
    this.#events ??= Object.freeze(Object.fromEntries(this.#eventDeclarations.map(event => [event.name, event.buildEvent(this)])))
    return this.#events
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
   * The rules a model's declarations must follow: its attributes, its own
   * rules, then its callbacks and events, of which only one is published at
   * each moment; checked the first time the model is built.
   *
   * @throws {import('../declarations/index.js').DeclarationError} naming the model and the declaration
   */
  validateDeclarations () {
    this.#fields.validateDeclarations(this)
    this.#validationRules.validateDeclarations(this)
    this.#callbackDeclarations.forEach(callback => callback.validateDeclaration(this))
    this.#eventMomentsMustBeUnique()
  }

  #eventMomentsMustBeUnique () {
    duplicatesIn(this.#eventDeclarations.map(event => event.moment))
      .forEach(moment => this.raiseDslDeclarationErrorWith(`publishes two events ${moment}: their names would clash`))
  }
}
