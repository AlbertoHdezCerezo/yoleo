import { BaseDefinition, duplicatesIn, Validations } from '../declarations/index.js'

/**
 * Everything a model declares in its static block: its attributes (the
 * declarations library's field declarations), its own validations, the store it
 * lives in, its callbacks, the events it publishes and its associations. The DSL
 * (ModelDefinitionDsl) writes it; the model reads it to set its values, to
 * validate them and to run its callbacks. `validate()` enforces the rules a
 * definition must follow, once.
 *
 * @example
 * const definition = new ModelDefinition(Download)
 * definition.declareField(new FieldDeclaration('name', String, { required: true }))
 * definition.validations.declare(['nameHasNoSlash'])
 * await definition.errorsFor(download) // [ValidationError { field: 'name', rule: 'nameHasNoSlash' }]
 */
export class ModelDefinition extends BaseDefinition {
  /** @type {import('../declarations/index.js').FieldDeclaration[]} */
  #fieldDeclarations = []
  /** @type {Validations} */
  #validations = new Validations()
  /** @type {string | null} */
  #storeName = null
  /**
   * @type {Array<import('./callback_declaration.js').CallbackDeclaration | import('./event_declaration.js').EventDeclaration
   *   | import('./has_many_declaration.js').HasManyDeclaration>} in declared order
   */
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
    copy.#fieldDeclarations = [...this.#fieldDeclarations]
    copy.#validations = this.#validations.copy()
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
   * Declares a `hasMany` association, which is also an `afterDestroy`
   * callback (it destroys the associated models when dependent), and defines
   * its method on the model.
   *
   * @param {import('./has_many_declaration.js').HasManyDeclaration} association
   */
  declareAssociation (association) {
    association.defineOn(this.owner)
    this.#callbackDeclarations.push(association)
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

  /** @param {import('../declarations/index.js').FieldDeclaration} fieldDeclaration one attribute */
  declareField (fieldDeclaration) {
    this.#fieldDeclarations.push(fieldDeclaration)
  }

  /**
   * @param {string} name
   * @returns {boolean} whether it declares a field of that name
   */
  declaresField (name) {
    return this.#fieldDeclarations.some(declaration => declaration.name === name)
  }

  /** @returns {import('../declarations/index.js').FieldDeclaration[]} the model's attributes, in declared order */
  get fieldDeclarations () {
    return this.#fieldDeclarations
  }

  /** @returns {Validations} the model's own validations, in declared order */
  get validations () {
    return this.#validations
  }

  /**
   * Validates a model's values: each attribute's rules, attribute by
   * attribute in declared order, then the model's own validations, awaited,
   * so one may be an async method (see `Validations#awaitErrorsFor`).
   *
   * @param {object} model an instance of the model this definition belongs to
   * @returns {Promise<import('../declarations/index.js').ValidationError[]>} the rules broken, in order
   */
  async errorsFor (model) {
    const fieldErrors = this.#fieldDeclarations.flatMap(declaration => declaration.fieldOf(model).errors())
    return [...fieldErrors, ...await this.#validations.awaitErrorsFor(model)]
  }

  /**
   * The rules a model's declarations must follow: its attributes, its own
   * validations, then its callbacks and events, of which only one is published at
   * each moment; checked the first time the model is built.
   *
   * @throws {import('../declarations/index.js').DeclarationError} naming the model and the declaration
   */
  validateDeclarations () {
    this.#fieldNamesMustBeUnique()
    this.#fieldDeclarations.forEach(declaration => declaration.validateDeclaration(this))
    this.#validations.validateDeclarations(this)
    this.#callbackDeclarations.forEach(callback => callback.validateDeclaration(this))
    this.#eventMomentsMustBeUnique()
  }

  #fieldNamesMustBeUnique () {
    duplicatesIn(this.#fieldDeclarations.map(({ name }) => name))
      .forEach(name => this.raiseDslDeclarationErrorWith(`field "${name}" is declared twice`))
  }

  #eventMomentsMustBeUnique () {
    duplicatesIn(this.#eventDeclarations.map(event => event.moment))
      .forEach(moment => this.raiseDslDeclarationErrorWith(`publishes two events ${moment}: their names would clash`))
  }
}
