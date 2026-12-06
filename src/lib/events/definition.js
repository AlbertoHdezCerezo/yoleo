import { BaseDefinition, Fields, ValidationRules } from '../declarations/index.js'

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
 * fields (the declarations library's fields) and its own validation rules.
 * The DSL (EventDefinitionDsl) writes it; the event reads it to set its
 * fields and to validate them. `validate()` enforces the rules a definition
 * must follow, once, and claims the event's name.
 *
 * @example
 * const definition = new EventDefinition(DownloadChanged)
 * definition.declareName('download.changed')
 * definition.fields.declare(new Field('id', String, { required: true }))
 * definition.errorsFor(event) // [ValidationError { owner: 'DownloadChanged', field: 'id', rule: 'required' }]
 */
export class EventDefinition extends BaseDefinition {
  /** @type {string | null} */
  #name = null
  /** @type {Fields} */
  #fields = new Fields()
  /** @type {ValidationRules} */
  #validationRules = new ValidationRules()

  /**
   * @param {Function} owner the subclass the copy belongs to
   * @returns {EventDefinition} a copy to add to without changing this one, not validated yet
   */
  copy (owner) {
    const copy = new EventDefinition(owner)
    copy.#name = this.#name
    copy.#fields = this.#fields.copy()
    copy.#validationRules = this.#validationRules.copy()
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

  /** @returns {Fields} the event's payload fields, in declared order */
  get fields () {
    return this.#fields
  }

  /** @returns {ValidationRules} the event's own rules, in declared order */
  get validationRules () {
    return this.#validationRules
  }

  /**
   * Validates an event's fields: each field's built-in rules, then the
   * event's own rules (see `ValidationRules#errorsFor`).
   *
   * @param {object} event an instance of the event this definition belongs to
   * @returns {import('../declarations/index.js').ValidationError[]} the rules broken, in order
   */
  errorsFor (event) {
    return this.#validationRules.errorsFor(event, { fields: this.#fields, owner: this.ownerName })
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
   * fields, then its own rules.
   *
   * @throws {import('../declarations/index.js').DeclarationError} naming the event and the declaration
   */
  validateDeclarations () {
    this.#nameMustBeDeclared()
    this.#nameMustBeUnique()
    this.#fieldsCannotBeNamedLikeTheContext()
    this.#fields.validateDeclarations(this)
    this.#validationRules.validateDeclarations(this)
  }

  #nameMustBeDeclared () {
    if (!this.#name) this.raiseDslDeclarationErrorWith('has no name; declare it with this.named(name)')
  }

  #nameMustBeUnique () {
    const owner = eventsByName.get(this.#name)
    if (owner && owner !== this.owner) this.raiseDslDeclarationErrorWith(`name "${this.#name}" is already used by ${owner.name}`)
  }

  #fieldsCannotBeNamedLikeTheContext () {
    this.#fields.all
      .filter(({ name }) => CONTEXT_FIELDS.includes(name))
      .forEach(({ name }) => this.raiseDslDeclarationErrorWith(`field "${name}" is named like a context field (${CONTEXT_FIELDS.join(', ')})`))
  }
}
