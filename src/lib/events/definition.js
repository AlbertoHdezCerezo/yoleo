import { BaseDefinition, duplicatesIn, Validations } from '../declarations/index.js'

/**
 * The context of an event, set by YoLeo and never taken from the payload: no
 * field may take one of these names.
 */
const CONTEXT_FIELDS = ['eventId', 'replyTo', 'sender', 'sentAt']

/**
 * Every event name a validated definition uses, and its event class: a name
 * is unique across YoLeo, since pages and managers subscribe to it.
 *
 * @type {Map<string, Function>}
 */
const eventsByName = new Map()

/**
 * Everything an event declares in its static block: its name, its payload
 * fields (the declarations library's field declarations) and its own
 * validations.
 * The DSL (EventDefinitionDsl) writes it; the event reads it to set its
 * fields and to validate them. `validate()` enforces the rules a definition
 * must follow, once, and claims the event's name.
 *
 * @example
 * const definition = new EventDefinition(DownloadChanged)
 * definition.declareName('download.changed')
 * definition.declareField(new FieldDeclaration('id', String, { required: true }))
 * definition.errorsFor(event) // [ValidationError { field: 'id', rule: 'required' }]
 */
export class EventDefinition extends BaseDefinition {
  /** @type {string | null} */
  #name = null
  /** @type {import('../declarations/index.js').FieldDeclaration[]} */
  #fieldDeclarations = []
  /** @type {Validations} */
  #validations = new Validations()

  /**
   * @param {Function} owner the subclass the copy belongs to
   * @returns {EventDefinition} a copy to add to without changing this one, not validated yet
   */
  copy (owner) {
    const copy = new EventDefinition(owner)
    copy.#name = this.#name
    copy.#fieldDeclarations = [...this.#fieldDeclarations]
    copy.#validations = this.#validations.copy()
    return copy
  }

  /** @param {string} name the name pages and managers subscribe to (`'download.changed'`) */
  declareName (name) {
    this.#name = name
  }

  /** @returns {string | null} the name pages and managers subscribe to; `null` until declared */
  get name () {
    return this.#name
  }

  /** @param {import('../declarations/index.js').FieldDeclaration} fieldDeclaration one payload field */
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

  /** @returns {import('../declarations/index.js').FieldDeclaration[]} the event's payload fields, in declared order */
  get fieldDeclarations () {
    return this.#fieldDeclarations
  }

  /** @returns {Validations} the event's own validations, in declared order */
  get validations () {
    return this.#validations
  }

  /**
   * Validates an event's fields: each field's rules, field by field in
   * declared order, then the event's own validations (see
   * `Validations#errorsFor`).
   *
   * @param {object} event an instance of the event this definition belongs to
   * @returns {import('../declarations/index.js').ValidationError[]} the rules broken, in order
   */
  errorsFor (event) {
    const fieldErrors = this.#fieldDeclarations.flatMap(declaration => declaration.fieldOf(event).errors())
    return [...fieldErrors, ...this.#validations.errorsFor(event)]
  }

  /**
   * Checks the declarations, the first time, then claims the event's name:
   * pages and managers find an event by it.
   *
   * @throws {import('../declarations/index.js').DeclarationError} naming the event and the declaration
   */
  validate () {
    super.validate()
    eventsByName.set(this.#name, this.owner)
  }

  /**
   * The rules an event's declarations must follow: its name, then its
   * fields, then its own validations.
   *
   * @throws {import('../declarations/index.js').DeclarationError} naming the event and the declaration
   */
  validateDeclarations () {
    this.#nameMustBeDeclared()
    this.#nameMustBeUnique()
    this.#fieldsCannotBeNamedLikeTheContext()
    this.#fieldNamesMustBeUnique()
    this.#fieldDeclarations.forEach(declaration => declaration.validateDeclaration(this))
    this.#validations.validateDeclarations(this)
  }

  #nameMustBeDeclared () {
    if (!this.#name) this.raiseDslDeclarationErrorWith('has no name; declare it with this.named(name)')
  }

  #nameMustBeUnique () {
    const owner = eventsByName.get(this.#name)
    if (owner && owner !== this.owner) this.raiseDslDeclarationErrorWith(`name "${this.#name}" is already used by ${owner.name}`)
  }

  #fieldNamesMustBeUnique () {
    duplicatesIn(this.#fieldDeclarations.map(({ name }) => name))
      .forEach(name => this.raiseDslDeclarationErrorWith(`field "${name}" is declared twice`))
  }

  #fieldsCannotBeNamedLikeTheContext () {
    this.#fieldDeclarations
      .filter(({ name }) => CONTEXT_FIELDS.includes(name))
      .forEach(({ name }) => this.raiseDslDeclarationErrorWith(`field "${name}" is named like a context field (${CONTEXT_FIELDS.join(', ')})`))
  }
}
