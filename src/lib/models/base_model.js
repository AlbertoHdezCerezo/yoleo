import { extend } from '../declarations/index.js'
import { ArgumentError, PersistenceError } from './errors.js'
import { ModelDefinitionDsl } from './mixins/model_definition_dsl.js'
import { ModelStore } from './model_store.js'
import { SavedValues } from './saved_values.js'

/**
 * What a model's events are published through: the background's
 * `EventBroadcaster`, a page's `MessageClient`, a `MockApplicationContext`.
 *
 * @typedef {object} Publisher
 * @property {(event: import('../events/index.js').BaseEvent) => Promise<void> | void} publish
 * @property {import('../events/base_event.js').EventSender} sender who the events are from
 */

/**
 * The base class of YoLeo's data models, Rails-style: a model holds its
 * values and validates them, like a form object, then saves them in the
 * vault. Its `static {}` block declares its store, its attributes, its own
 * rules, its callbacks and the events it publishes, with the DSL in
 * ModelDefinitionDsl. See docs/design/models.md.
 *
 * @example
 * class Download extends BaseModel {
 *   static {
 *     this.storedIn('downloads')
 *     this.attribute('name', String, { required: true })
 *     this.attribute('status', String, { in: ['queued', 'running', 'succeeded'], default: 'queued' })
 *     this.validates('nameHasNoSlash')
 *   }
 *
 *   nameHasNoSlash (errors) { if (this.name?.includes('/')) errors.add('name', 'nameHasNoSlash') }
 * }
 *
 * const download = new Download({ name: 'a/b' })
 * download.status           // 'queued'
 * await download.validate() // false
 * download.errors           // [ValidationError { field: 'name', rule: 'nameHasNoSlash' }]
 * await download.save()     // false: nothing written
 */
export class BaseModel {
  static {
    extend(this, ModelDefinitionDsl)
  }

  /** @type {import('../storage/index.js').Database | Promise<import('../storage/index.js').Database> | null} */
  static #database = null
  /** @type {Publisher | null} */
  static #publisher = null

  /**
   * Builds the model back from what `toObject()` returned. Keys it does not
   * declare are left out, not refused: an older or newer version of YoLeo
   * may have written them.
   *
   * @param {Record<string, unknown>} object
   * @returns {BaseModel} an instance of the class it is called on
   */
  static fromObject (object) {
    return new this(Object.fromEntries(Object.entries(object).filter(([key]) => this.definition.declaresField(key))))
  }

  /**
   * Builds the model as it is stored: not a draft, so saving it writes only
   * the attributes changed since. A model's events read their model with it.
   *
   * @param {Record<string, unknown>} record a stored model's values, as `toObject()` returned them
   * @returns {BaseModel} an instance of the class it is called on
   */
  static fromRecord (record) {
    const model = this.fromObject(record)
    model.#rememberSaved()
    return model
  }

  /**
   * The events the model publishes, by the name it declared them with
   * (`this.publishes`): `Download.Events.DownloadUpdated`.
   *
   * @example
   * Notice.Events.NoticeCreated.subscribe(context, (event) => this.#add(event.notice))
   *
   * @returns {Readonly<Record<string, typeof import('../events/index.js').BaseEvent>>}
   * @throws {import('../declarations/index.js').DeclarationError} when the model's declarations are wrong
   */
  static get Events () {
    return this.definition.events
  }

  /**
   * Sets what every model's events are published through, once, where the
   * background or a page starts, like `useDatabase`: the background's
   * `EventBroadcaster`, a page's `MessageClient`, a `MockApplicationContext`
   * in specs and stories.
   *
   * @param {Publisher | null} publisher
   */
  static usePublisher (publisher) {
    BaseModel.#publisher = publisher
  }

  /**
   * Sets the vault every stored model reads and writes, once, where the
   * background starts. It may be still opening: the background's router
   * listens before the database opens, so each operation waits for it, and
   * rejects with its `StorageError` when it cannot open.
   *
   * @param {import('../storage/index.js').Database | Promise<import('../storage/index.js').Database> | null} database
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
    return this.fromRecord(record)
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

    const models = (await store.all()).map(record => this.fromRecord(record))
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
   * @throws {PersistenceError} when the model publishes events and no publisher is set
   */
  static #validatePublisherIsSet (model) {
    if (model.definition.eventDeclarations.length > 0 && BaseModel.#publisher === null) {
      throw new PersistenceError(`${model.name}: it publishes events and no publisher is set; call BaseModel.usePublisher(publisher) first`)
    }
  }

  /**
   * @param {typeof BaseModel} model
   * @param {Record<string, unknown>} values
   * @throws {ArgumentError} naming the first key the model does not declare
   */
  static #keysMustBeAttributes (model, values) {
    Object.keys(values)
      .filter(key => !model.definition.declaresField(key))
      .forEach(key => { throw new ArgumentError(`${model.name}: "${key}" is not one of its attributes`) })
  }

  /** @type {Map<string, unknown>} attribute name → value */
  #values = new Map()
  /** @type {import('../declarations/index.js').ValidationError[]} */
  #errors = []
  /** @type {boolean} */
  #draft = true
  /** @type {boolean} */
  #destroyed = false
  /** @type {SavedValues | null} the values as last read or saved; `null` for a draft */
  #saved = null

  /**
   * Sets each declared attribute from `values`, its default otherwise, each
   * through the attribute's normaliser, if it declares one; so does assigning
   * an attribute later. The values are not validated: call `validate()`.
   *
   * @param {Record<string, unknown>} [values]
   * @throws {import('../declarations/index.js').DeclarationError} the first time the model is built, when its definition is wrong
   * @throws {ArgumentError} when `values` has a key the model does not declare
   */
  constructor (values = {}) {
    const { definition } = this.#model
    definition.validate()
    BaseModel.#keysMustBeAttributes(this.#model, values)

    definition.fieldDeclarations.forEach(field => {
      const { name } = field
      this.#values.set(name, field.initialValueFrom(values))
      Object.defineProperty(this, name, {
        get: () => this.#values.get(name),
        set: value => this.#values.set(name, field.normalized(value)),
        enumerable: true
      })
    })
  }

  /**
   * Validates the values, filling `errors`. A rule of the model's own may be
   * an async method, such as one that reads the vault to say a value is unique.
   *
   * @returns {Promise<boolean>} whether the values break no rule
   */
  async validate () {
    this.#errors = await this.#model.definition.errorsFor(this)
    return this.#errors.length === 0
  }

  /** @returns {import('../declarations/index.js').ValidationError[]} the rules the values broke at the last `validate()`, in order */
  get errors () {
    return this.#errors
  }

  /** @returns {boolean} whether the model was never saved: built with `new`, not read from the vault */
  get draft () {
    return this.#draft
  }

  /**
   * Validates the model, then writes it, running its callbacks around the
   * write, in declared order, awaiting each: `beforeSave`, then
   * `beforeCreate` or `beforeUpdate`, the write, `afterCreate` or
   * `afterUpdate`, then `afterSave`. Events are published as
   * after-callbacks. A draft is given an id and stored whole (create); a
   * stored model writes only the attributes changed since it was read or
   * last saved (update), so two saves of the same record that change
   * different attributes keep both changes. A stored model with no changes
   * writes nothing and runs no callbacks.
   *
   * @returns {Promise<boolean>} whether it was valid and written; when not, `errors` lists every rule broken,
   *   and no callback ran
   * @throws {PersistenceError} when the model was destroyed, no database is set, the model declares no store,
   *   or it publishes events and no publisher is set
   * @throws {Error} what a callback or the publisher throws; when an after-callback throws, the model is
   *   already written
   */
  async save () {
    this.#validateIsNotDestroyed()
    const store = BaseModel.#storeOf(this.#model)
    BaseModel.#validatePublisherIsSet(this.#model)
    if (!(await this.validate())) return false

    if (this.#draft) {
      await this.#create(store)
    } else if (this.#changes.length > 0) {
      await this.#update(store)
    }
    return true
  }

  /**
   * Deletes the model's record, running `beforeDestroy` before and
   * `afterDestroy` after, in declared order. The model cannot be saved
   * again: build a new one.
   *
   * @returns {Promise<void>}
   * @throws {PersistenceError} when no database is set, the model declares no store, or it publishes events and
   *   no publisher is set
   * @throws {Error} what a callback or the publisher throws; when `afterDestroy` throws, the record is
   *   already deleted
   */
  async destroy () {
    const store = BaseModel.#storeOf(this.#model)
    BaseModel.#validatePublisherIsSet(this.#model)

    await this.#runCallbacks('beforeDestroy')
    await store.delete(this.id)
    this.#destroyed = true
    await this.#runCallbacks('afterDestroy')
  }

  /** @returns {Record<string, unknown>} every attribute by name, as a plain object for the vault */
  toObject () {
    return Object.fromEntries(this.#values)
  }

  /** @param {ModelStore} store */
  async #create (store) {
    await this.#runCallbacks('beforeSave')
    await this.#runCallbacks('beforeCreate')
    const id = crypto.randomUUID()
    await store.insert({ ...this.toObject(), id })
    this.id = id
    this.#rememberSaved()
    await this.#runCallbacks('afterCreate')
    await this.#runCallbacks('afterSave')
  }

  /** @param {ModelStore} store */
  async #update (store) {
    await this.#runCallbacks('beforeSave')
    await this.#runCallbacks('beforeUpdate')
    // Read after the before-callbacks, so what they change is written too
    await store.update(this.id, this.#saved.changesIn(this.toObject()))
    this.#rememberSaved()
    await this.#runCallbacks('afterUpdate')
    await this.#runCallbacks('afterSave')
  }

  /** @returns {string[]} the attributes changed since the model was read or last saved */
  get #changes () {
    return Object.keys(this.#saved.changesIn(this.toObject()))
  }

  /**
   * Runs the callbacks of a moment, events included, in declared order,
   * each once the one before it has finished.
   *
   * @param {string} moment
   * @returns {Promise<void>}
   */
  async #runCallbacks (moment) {
    await this.#model.definition.callbackDeclarationsFor(moment).reduce(async (previous, callback) => {
      await previous
      await callback.runOn(this, BaseModel.#publisher)
    }, Promise.resolve())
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
