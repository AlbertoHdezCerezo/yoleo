import { Attribute } from './attribute.js'
import { ModelDefinition } from './definition.js'
import { ArgumentError, PersistenceError } from './errors.js'
import { ModelStore } from './model_store.js'
import { SavedValues } from './saved_values.js'

/** @type {WeakMap<Function, ModelDefinition>} */
const definitions = new WeakMap()

/**
 * The base class of YoLeo's data models, Rails-style: a model holds its
 * values and validates them, like a form object, then saves them in the
 * vault. Its `static {}` block declares its store, its attributes and its own
 * rules. See docs/design/models.md.
 *
 * @example
 * class Download extends BaseModel {
 *   static {
 *     this.storedIn('downloads')
 *     this.attribute('name', String, { required: true })
 *     this.attribute('status', String, { in: ['queued', 'running', 'succeeded'], default: 'queued' })
 *     this.validates('nameHasNoSlash', { attribute: 'name' })
 *   }
 *
 *   nameHasNoSlash () { return !this.name.includes('/') }
 * }
 *
 * const download = new Download({ name: 'a/b' })
 * download.status     // 'queued'
 * download.validate() // false
 * download.errors     // [ValidationError { attribute: 'name', rule: 'nameHasNoSlash' }]
 * await download.save() // false: nothing written
 */
export class BaseModel {
  /** @type {import('../storage/index.js').Database | null} */
  static #database = null

  /** @returns {ModelDefinition} what this class declares, its parent's declarations included */
  static get definition () {
    if (!definitions.has(this)) {
      // BaseModel starts empty; each subclass from a copy of its parent's
      const inherited = Object.getPrototypeOf(this).definition
      definitions.set(this, inherited ? inherited.copy(this) : new ModelDefinition(this))
    }
    return definitions.get(this)
  }

  /**
   * Declares the vault store the model's records live in, by id. The model
   * gets an `id` attribute, a `String` that `save()` gives it the first time.
   *
   * @param {string} name one of the stores the database was opened with
   */
  static storedIn (name) {
    this.definition.declareStore(name)
    this.definition.declareAttribute(new Attribute('id', String))
  }

  /**
   * Declares one attribute, read and written as `model.<name>`.
   *
   * @param {string} name
   * @param {import('./attribute.js').AttributeType} type
   * @param {object} [options]
   * @param {boolean} [options.required] whether `null`, `undefined` and `''` break it
   * @param {unknown} [options.default] the value it starts with, or a function returning a fresh one each time;
   *   without it, `null`, or `[]` for `Array` and `{}` for `Object`
   * @param {unknown[]} [options.in] the only values allowed (an enum)
   */
  static attribute (name, type, options) {
    this.definition.declareAttribute(new Attribute(name, type, options))
  }

  /**
   * Declares rules of the model's own, each an instance method named after
   * the rule that returns false when the model breaks it.
   *
   * @example
   * this.validates('nameHasNoSlash', 'nameIsShort', { attribute: 'name' })
   *
   * @param {...(string | { attribute?: string })} rules the rules' names, then, optionally, the attribute their errors
   *   point at; without it, the errors are about the whole model
   */
  static validates (...rules) {
    const options = typeof rules.at(-1) === 'object' ? rules.pop() : {}
    this.definition.declareValidations(rules, options)
  }

  /**
   * Builds the model back from what `toObject()` returned. Keys it does not
   * declare are left out, not refused: an older or newer version of YoLeo
   * may have written them.
   *
   * @param {Record<string, unknown>} object
   * @returns {BaseModel} an instance of the class it is called on
   */
  static fromObject (object) {
    return new this(Object.fromEntries(Object.entries(object).filter(([key]) => this.definition.declares(key))))
  }

  /**
   * Sets the opened vault every stored model reads and writes, once, where
   * the background starts.
   *
   * @param {import('../storage/index.js').Database | null} database
   */
  static useDatabase (database) {
    BaseModel.#database = database
  }

  /**
   * @param {string} id
   * @returns {Promise<BaseModel>} the stored model, an instance of the class it is called on
   * @throws {PersistenceError} when no database is set, or the model declares no store
   * @throws {import('../storage/index.js').RecordNotFoundError} when there is no record with that id
   */
  static async find (id) {
    const record = await BaseModel.#storeOf(this).find(id)
    return BaseModel.#read(this, record)
  }

  /**
   * Finds the stored models whose attributes equal every value in
   * `conditions`. Equality only, filtered in memory: no query language and no
   * indexes until a list needs them.
   *
   * @example
   * await Download.search({ status: 'running' })
   *
   * @param {Record<string, unknown>} [conditions] attribute name → the value it must have; none for every model
   * @returns {Promise<BaseModel[]>} instances of the class it is called on
   * @throws {PersistenceError} when no database is set, or the model declares no store
   * @throws {ArgumentError} when `conditions` has a key the model does not declare
   */
  static async search (conditions = {}) {
    const store = BaseModel.#storeOf(this)
    BaseModel.#keysMustBeAttributes(this, conditions)

    const models = (await store.all()).map(record => BaseModel.#read(this, record))
    return models.filter(model => Object.entries(conditions).every(([name, value]) => model[name] === value))
  }

  /**
   * @param {typeof BaseModel} model
   * @returns {ModelStore}
   * @throws {PersistenceError} when no database is set, or the model declares no store
   */
  static #storeOf (model) {
    return new ModelStore({ database: BaseModel.#database, model: model.name, name: model.definition.storeName })
  }

  /**
   * @param {typeof BaseModel} model
   * @param {import('../storage/store.js').StorageRecord} record
   * @returns {BaseModel} the model the record holds, not a draft
   */
  static #read (model, record) {
    const read = model.fromObject(record)
    read.#rememberSaved()
    return read
  }

  /**
   * @param {typeof BaseModel} model
   * @param {Record<string, unknown>} values
   * @throws {ArgumentError} naming the first key the model does not declare
   */
  static #keysMustBeAttributes (model, values) {
    Object.keys(values)
      .filter(key => !model.definition.declares(key))
      .forEach(key => { throw new ArgumentError(`${model.name}: "${key}" is not one of its attributes`) })
  }

  /** @type {Map<string, unknown>} attribute name → value */
  #values = new Map()
  /** @type {import('./errors.js').ValidationError[]} */
  #errors = []
  /** @type {boolean} */
  #draft = true
  /** @type {boolean} */
  #destroyed = false
  /** @type {SavedValues | null} the values as last read or saved; `null` for a draft */
  #saved = null

  /**
   * Sets each declared attribute from `values`, its default otherwise. The
   * values are not validated: call `validate()`.
   *
   * @param {Record<string, unknown>} [values]
   * @throws {import('./errors.js').DeclarationError} the first time the model is built, when its definition is wrong
   * @throws {ArgumentError} when `values` has a key the model does not declare
   */
  constructor (values = {}) {
    const { definition } = this.#model
    definition.validate()
    BaseModel.#keysMustBeAttributes(this.#model, values)

    definition.attributes.forEach(attribute => {
      const { name } = attribute
      this.#values.set(name, Object.hasOwn(values, name) ? values[name] : attribute.initialValue)
      Object.defineProperty(this, name, {
        get: () => this.#values.get(name),
        set: value => this.#values.set(name, value),
        enumerable: true
      })
    })
  }

  /**
   * Validates the values, filling `errors`.
   *
   * @returns {boolean} whether the values break no rule
   */
  validate () {
    this.#errors = this.#model.definition.errorsFor(this)
    return this.#errors.length === 0
  }

  /** @returns {import('./errors.js').ValidationError[]} the rules the values broke at the last `validate()`, in order */
  get errors () {
    return this.#errors
  }

  /** @returns {boolean} whether the model was never saved: built with `new`, not read from the vault */
  get draft () {
    return this.#draft
  }

  /**
   * Validates the model, then writes it. A draft is given an id and stored
   * whole; a stored model writes only the attributes changed since it was
   * read or last saved, so two saves of the same record that change
   * different attributes keep both changes.
   *
   * @returns {Promise<boolean>} whether it was valid and written; when not, `errors` lists every rule broken
   * @throws {PersistenceError} when the model was destroyed, no database is set, or the model declares no store
   */
  async save () {
    this.#validateIsNotDestroyed()
    const store = BaseModel.#storeOf(this.#model)
    if (!this.validate()) return false

    if (this.#draft) {
      const id = crypto.randomUUID()
      await store.insert({ ...this.toObject(), id })
      this.id = id
    } else {
      const changes = this.#saved.changesIn(this.toObject())
      if (Object.keys(changes).length > 0) await store.update(this.id, changes)
    }
    this.#rememberSaved()
    return true
  }

  /**
   * Deletes the model's record. The model cannot be saved again: build a new one.
   *
   * @returns {Promise<void>}
   * @throws {PersistenceError} when no database is set, or the model declares no store
   */
  async destroy () {
    await BaseModel.#storeOf(this.#model).delete(this.id)
    this.#destroyed = true
  }

  /** @returns {Record<string, unknown>} every attribute by name, as a plain object for the vault */
  toObject () {
    return Object.fromEntries(this.#values)
  }

  /** @returns {typeof BaseModel} */
  get #model () {
    return /** @type {typeof BaseModel} */ (this.constructor)
  }

  /** Marks the values as the ones in the vault: the model is no longer a draft. */
  #rememberSaved () {
    this.#draft = false
    this.#saved = new SavedValues(this.toObject())
  }

  #validateIsNotDestroyed () {
    if (this.#destroyed) {
      throw new PersistenceError(`${this.#model.name} "${this.id}": it was destroyed and cannot be saved again`)
    }
  }
}
