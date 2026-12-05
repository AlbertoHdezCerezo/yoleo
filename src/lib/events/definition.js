import { BaseDefinition, duplicatesIn, propertyDescriptorOf } from '../declarations/index.js'
import { Attribute } from '../model/index.js'
import { ValidationError } from './errors.js'

/**
 * The context of an event, set by YoLeo and never taken from the payload: no
 * field may take one of these names.
 */
const CONTEXT_FIELDS = ['requestId', 'sender', 'sentAt']

/** The field of an answer that holds its outcome. */
const OUTCOME_FIELD = 'outcome'

/**
 * Every event name a validated definition uses, and its event class: a name
 * is unique across YoLeo, since pages and managers subscribe to it.
 *
 * @type {Map<string, Function>}
 */
const eventsByName = new Map()

/**
 * One rule of an event's own: an instance method named after the rule that
 * returns `false` when the event breaks it, and the field its error points at.
 */
class EventValidation {
  /** @type {string} */
  #rule
  /** @type {string | null} */
  #field

  /**
   * @param {string} rule the name of the rule, and of the event's method
   * @param {string | null} field `null` when the rule is about the whole event
   */
  constructor (rule, field) {
    this.#rule = rule
    this.#field = field
  }

  /** @returns {string} */
  get rule () {
    return this.#rule
  }

  /** @returns {string | null} */
  get field () {
    return this.#field
  }

  /**
   * @param {object} event
   * @returns {boolean} whether the event's method of the rule's name returns false
   */
  isBrokenBy (event) {
    return !event[this.#rule]()
  }
}

/**
 * One possible outcome of an answer and the fields it carries.
 *
 * @example
 * new Outcome('started', [new Attribute('download', Object, { required: true })])
 */
export class Outcome {
  /** @type {string} */
  #name
  /** @type {Attribute[]} */
  #fields

  /**
   * @param {string} name
   * @param {Attribute[]} fields in declared order
   */
  constructor (name, fields) {
    this.#name = name
    this.#fields = fields
  }

  /** @returns {string} */
  get name () {
    return this.#name
  }

  /** @returns {Attribute[]} in declared order */
  get fields () {
    return this.#fields
  }
}

/**
 * Everything an event declares in its static block: its name, its payload
 * fields, its own rules and, for an answer, its outcomes. The DSLs
 * (EventDefinitionDsl, AnswerDefinitionDsl) write it; the event reads it to
 * set its fields and to validate them. `validate()` enforces the rules a
 * definition must follow, once, and claims the event's name.
 *
 * @example
 * const definition = new EventDefinition(DownloadChanged)
 * definition.declareName('download.changed')
 * definition.declareField(new Attribute('id', String, { required: true }))
 * definition.errorsFor(event) // [ValidationError { attribute: 'id', rule: 'required' }]
 */
export class EventDefinition extends BaseDefinition {
  /** @type {string | null} */
  #name = null
  /** @type {Attribute[]} */
  #fields = []
  /** @type {EventValidation[]} */
  #validations = []
  /** @type {Outcome[]} */
  #outcomes = []

  /**
   * @param {Function} owner the subclass the copy belongs to
   * @returns {EventDefinition} a copy to add to without changing this one, not validated yet
   */
  copy (owner) {
    const copy = new EventDefinition(owner)
    copy.#name = this.#name
    copy.#fields = [...this.#fields]
    copy.#validations = [...this.#validations]
    copy.#outcomes = [...this.#outcomes]
    return copy
  }

  /** @param {string} name the name pages and managers subscribe to (`'download.changed'`) */
  declareName (name) {
    this.#name = name
  }

  /** @param {Attribute} field */
  declareField (field) {
    this.#fields.push(field)
  }

  /**
   * @param {string[]} rules instance methods of the event, each returning false when the event breaks its rule
   * @param {object} [options]
   * @param {string | null} [options.field] the field the errors point at; without it, the whole event
   */
  declareValidations (rules, { field = null } = {}) {
    this.#validations.push(...rules.map(rule => new EventValidation(rule, field)))
  }

  /** @param {Outcome} outcome */
  declareOutcome (outcome) {
    this.#outcomes.push(outcome)
  }

  /** @returns {string | null} the name pages and managers subscribe to; `null` until declared */
  get name () {
    return this.#name
  }

  /**
   * The fields an event with these values carries: every declared field and,
   * for an answer, its outcome and the fields of that outcome.
   *
   * @param {{ outcome?: unknown }} values the values an event is built with, or the event itself
   * @returns {Attribute[]} in declared order
   */
  fieldsFor ({ outcome } = {}) {
    if (this.#outcomes.length === 0) return this.#fields

    const outcomeField = new Attribute(OUTCOME_FIELD, String, { required: true, in: this.#outcomes.map(({ name }) => name) })
    const outcomeFields = this.#outcomes.find(({ name }) => name === outcome)?.fields ?? []
    return [outcomeField, ...this.#fields, ...outcomeFields]
  }

  /**
   * Validates an event's fields: each field's built-in rules in declared
   * order (`required`, `type`, `in`), then the event's own rules in declared
   * order. A rule pointing at a field that broke `required` is skipped.
   *
   * @param {object} event an instance of the event this definition belongs to
   * @returns {ValidationError[]} the rules broken, in that order
   */
  errorsFor (event) {
    const builtIn = this.fieldsFor(event).flatMap(field =>
      field.rulesBrokenBy(event[field.name]).map(rule => this.#errorFor(field.name, rule)))
    const blank = builtIn.filter(error => error.rule === 'required').map(error => error.attribute)
    const own = this.#validations
      .filter(validation => !blank.includes(validation.field))
      .filter(validation => validation.isBrokenBy(event))
      .map(validation => this.#errorFor(validation.field, validation.rule))

    return [...builtIn, ...own]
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

  /** @throws {import('../declarations/index.js').DeclarationError} naming the event and the declaration */
  validateDeclarations () {
    this.#nameMustBeDeclared()
    this.#nameMustBeUnique()
    this.#outcomeNamesMustBeUnique()
    this.#fieldNamesMustBeUnique()
    this.#fieldsCannotBeNamedLikeTheContext()
    this.#fieldDeclarationsMustBeValid()
    this.#validationsMustBeMethodsOfTheEvent()
  }

  #nameMustBeDeclared () {
    if (!this.#name) this.raiseDslDeclarationErrorWith('has no name; declare it with this.named(name)')
  }

  #nameMustBeUnique () {
    const owner = eventsByName.get(this.#name)
    if (owner && owner !== this.owner) this.raiseDslDeclarationErrorWith(`name "${this.#name}" is already used by ${owner.name}`)
  }

  #outcomeNamesMustBeUnique () {
    duplicatesIn(this.#outcomes.map(({ name }) => name))
      .forEach(name => this.raiseDslDeclarationErrorWith(`outcome "${name}" is declared twice`))
  }

  // An outcome's fields may share a name with another outcome's, never with a field every outcome carries.
  #fieldNamesMustBeUnique () {
    [this.fieldsFor(), ...this.#outcomes.map(({ name }) => this.fieldsFor({ outcome: name }))]
      .flatMap(fields => duplicatesIn(fields.map(({ name }) => name)))
      .forEach(name => this.raiseDslDeclarationErrorWith(`field "${name}" is declared twice`))
  }

  #fieldsCannotBeNamedLikeTheContext () {
    this.#allFields()
      .filter(({ name }) => CONTEXT_FIELDS.includes(name))
      .forEach(({ name }) => this.raiseDslDeclarationErrorWith(`field "${name}" is named like a context field (${CONTEXT_FIELDS.join(', ')})`))
  }

  #fieldDeclarationsMustBeValid () {
    this.#allFields().forEach(field => field.validateDeclaration(this))
  }

  #validationsMustBeMethodsOfTheEvent () {
    // propertyDescriptorOf, so BaseEvent's `errors` and `payload` getters are never read on a prototype
    this.#validations
      .filter(({ rule }) => typeof propertyDescriptorOf(this.owner.prototype, rule)?.value !== 'function')
      .forEach(({ rule }) => this.raiseDslDeclarationErrorWith(`validation "${rule}" has no method of that name`))
  }

  /** @returns {Attribute[]} every declared field, each outcome's included */
  #allFields () {
    return [...this.#fields, ...this.#outcomes.flatMap(({ fields }) => fields)]
  }

  #errorFor (field, rule) {
    return new ValidationError({ model: this.owner.name, attribute: field, rule })
  }
}
