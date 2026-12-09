import { BaseEvent } from '../events/index.js'

/** What `after` may be, and the past tense its event is named with. */
const PAST_TENSES = new Map([
  ['create', 'created'],
  ['update', 'updated'],
  ['destroy', 'destroyed']
])

/** Always in the payload: every page finds the model by it. */
const ID_FIELD = 'id'

/**
 * One event a model publishes after it is created, updated or destroyed,
 * declared with `this.publishes(name, { after, fields })`. It builds the
 * event, a `BaseEvent` subclass named `<store>.<created|updated|destroyed>`
 * whose fields are the model's own, and publishes it as an after-callback:
 * `save()` and `destroy()` run it in declared order, with the other
 * callbacks of its moment.
 *
 * The event's name is `<Subject><Created|Updated|Destroyed>`, and the event
 * reads its model as `event.<subject>`: class names do not survive
 * minification, so the subject comes from the event's name.
 *
 * @example
 * const declaration = new EventDeclaration('DownloadUpdated', { after: 'update', fields: ['status'] })
 * const DownloadUpdated = declaration.buildEvent(Download.definition) // named 'downloads.updated', fields id and status
 * await declaration.runOn(download, publisher)                        // publishes a DownloadUpdated
 */
export class EventDeclaration {
  /** @type {string} */
  #name
  /** @type {string} */
  #after
  /** @type {string[] | null} */
  #fieldNames

  /**
   * @param {string} name the event class's name, `<Subject><Created|Updated|Destroyed>` (`'DownloadUpdated'`)
   * @param {object} options
   * @param {'create' | 'update' | 'destroy'} options.after when it is published
   * @param {string[]} [options.fields] the attributes it carries, besides `id`; all of them without it
   */
  constructor (name, { after, fields }) {
    this.#name = name
    this.#after = after
    this.#fieldNames = fields ?? null
  }

  /** @returns {string} the event class's name, the key it has in `Model.Events` */
  get name () {
    return this.#name
  }

  /** @returns {string} the callback moment it is published at: `'afterCreate'`, `'afterUpdate'` or `'afterDestroy'` */
  get moment () {
    return `after${capitalized(this.#after)}`
  }

  /**
   * Builds the event class; the model's definition builds it once, for
   * `Model.Events`. Its `event.<subject>` is the model, read as stored, so
   * saving it writes only what changed. When the event declares `fields`,
   * that model is partial: the attributes it does not carry hold their
   * defaults, not the stored values.
   *
   * @param {import('./definition.js').ModelDefinition} definition the model's definition, validated
   * @returns {typeof BaseEvent}
   */
  buildEvent (definition) {
    const model = definition.owner
    const Event = class extends BaseEvent {}
    Object.defineProperty(Event, 'name', { value: this.#name })
    Event.named(`${definition.storeName}.${PAST_TENSES.get(this.#after)}`)
    this.#fieldsOf(definition).forEach(field => Event.definition.declareField(field))
    Object.defineProperty(Event.prototype, this.#subject, {
      get () { return model.fromRecord(this.payload) }
    })
    return Event
  }

  /**
   * Publishes the event, with the model's values for its fields.
   *
   * @param {import('./base_model.js').BaseModel} model the model just created, updated or destroyed
   * @param {{ publish: (event: BaseEvent) => Promise<void> | void, sender: import('../events/base_event.js').EventSender }} publisher
   *   the one `BaseModel.usePublisher` set
   * @returns {Promise<void>}
   * @throws {Error} what the publisher throws: the model is already written
   */
  async runOn (model, publisher) {
    const Event = model.constructor.Events[this.#name]
    const payload = Object.fromEntries(Event.definition.fieldDeclarations.map(({ name }) => [name, model[name]]))
    await publisher.publish(new Event(payload, { sender: publisher.sender }))
  }

  /**
   * Validates the declaration: `after` is create, update or destroy, the
   * name ends in its past tense, the model is stored, every field listed is
   * one of its attributes, and none is named like the subject.
   *
   * @param {import('./definition.js').ModelDefinition} definition the model's definition, which raises the error
   * @throws {import('../declarations/index.js').DeclarationError} naming the model and the event
   */
  validateDeclaration (definition) {
    this.#afterMustBeAMoment(definition)
    this.#nameMustEndInThePastTense(definition)
    this.#modelMustBeStored(definition)
    this.#fieldsMustBeAttributes(definition)
    this.#subjectMustNotBeAField(definition)
  }

  /**
   * @param {import('./definition.js').ModelDefinition} definition
   * @returns {import('../declarations/index.js').FieldDeclaration[]} the model's fields it carries, `id` first when listed
   */
  #fieldsOf (definition) {
    const fields = definition.fieldDeclarations
    if (this.#fieldNames === null) return fields

    const names = [ID_FIELD, ...this.#fieldNames.filter(name => name !== ID_FIELD)]
    return names.map(name => fields.find(field => field.name === name))
  }

  /** @returns {string} the name's subject, lower camel case: `'download'` for `'DownloadUpdated'` */
  get #subject () {
    const subject = this.#name.slice(0, -this.#pastTense.length)
    return subject.charAt(0).toLowerCase() + subject.slice(1)
  }

  /** @returns {string} what the name ends in: `'Updated'` */
  get #pastTense () {
    return capitalized(PAST_TENSES.get(this.#after))
  }

  #afterMustBeAMoment (definition) {
    if (!PAST_TENSES.has(this.#after)) {
      this.#fail(definition, `after "${this.#after}" is not one of ${[...PAST_TENSES.keys()].join(', ')}`)
    }
  }

  #nameMustEndInThePastTense (definition) {
    const pastTense = this.#pastTense
    if (!this.#name.endsWith(pastTense) || this.#name === pastTense) {
      this.#fail(definition, `its name must be the subject followed by "${pastTense}"`)
    }
  }

  #modelMustBeStored (definition) {
    if (definition.storeName === null) this.#fail(definition, 'the model is not stored; declare its store with this.storedIn(name)')
  }

  #fieldsMustBeAttributes (definition) {
    (this.#fieldNames ?? [])
      .filter(name => !definition.declaresField(name))
      .forEach(name => this.#fail(definition, `field "${name}" is not one of the model's attributes`))
  }

  #subjectMustNotBeAField (definition) {
    if (definition.declaresField(this.#subject)) {
      this.#fail(definition, `the event reads the model as "${this.#subject}", which is also an attribute`)
    }
  }

  #fail (definition, message) {
    definition.raiseDslDeclarationErrorWith(`event ${this.#name}: ${message}`)
  }
}

/**
 * @param {string} word
 * @returns {string} the word with its first letter in upper case
 */
function capitalized (word) {
  return word.charAt(0).toUpperCase() + word.slice(1)
}
