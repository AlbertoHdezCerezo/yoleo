/** What `dependent` may be: destroying the owner destroys its associated models. */
const DEPENDENT_DESTROY = 'destroy'

/**
 * A model's `hasMany` association, declared with `this.hasMany(name, …)`:
 * the other models that point at it, read with the async method `<name>()`.
 * They point at it by a foreign key holding its id (`downloadId`), or, for a
 * model that can belong to several kinds of model, by a pair of attributes
 * named after `as`: `<as>Type`, the owner's store, and `<as>Id`, its id
 * (a polymorphic association). The store names the kind of owner because
 * class names do not survive minification.
 *
 * It is an `afterDestroy` callback too: with `dependent: 'destroy'`,
 * destroying the owner then destroys each of its associated models, through
 * their own `destroy()`.
 *
 * @example
 * class Download extends BaseModel {
 *   static {
 *     this.storedIn('downloads')
 *     this.hasMany('attempts', { model: () => Attempt, foreignKey: 'downloadId', order: 'number', dependent: 'destroy' })
 *   }
 * }
 *
 * await download.attempts() // Attempt.search({ downloadId: download.id }), by number
 */
export class HasManyDeclaration {
  /** @type {string} */
  #name
  /** @type {() => typeof import('./base_model.js').BaseModel} */
  #model
  /** @type {string | null} */
  #foreignKey
  /** @type {string | null} */
  #as
  /** @type {string | null} */
  #order
  /** @type {string | null} */
  #dependent
  /** @type {(this: import('./base_model.js').BaseModel) => Promise<import('./base_model.js').BaseModel[]>} */
  #reader

  /**
   * @param {string} name the method the owner reads its associated models with
   * @param {object} options
   * @param {() => typeof import('./base_model.js').BaseModel} options.model returns the associated model's class
   * @param {string} [options.foreignKey] the associated model's attribute holding the owner's id
   * @param {string} [options.as] instead of `foreignKey`: the associated model declares `<as>Type` and `<as>Id`
   * @param {string} [options.order] the associated model's attribute they are sorted by, ascending
   * @param {'destroy'} [options.dependent] destroys them when the owner is destroyed
   */
  constructor (name, { model, foreignKey = null, as = null, order = null, dependent = null }) {
    this.#name = name
    this.#model = model
    this.#foreignKey = foreignKey
    this.#as = as
    this.#order = order
    this.#dependent = dependent
    const association = this
    this.#reader = async function () { return association.#readFor(this) }
  }

  /** @returns {string} the method the owner reads its associated models with */
  get name () {
    return this.#name
  }

  /** @returns {string} the callback moment it runs at, when dependent: `'afterDestroy'` */
  get moment () {
    return 'afterDestroy'
  }

  /**
   * Defines the method `<name>()` on the owner's prototype, unless the owner
   * has a method of its own of that name, which validating it then refuses.
   *
   * @param {Function} owner the model class that declares it
   */
  defineOn (owner) {
    if (Object.hasOwn(owner.prototype, this.#name)) return

    Object.defineProperty(owner.prototype, this.#name, { value: this.#reader, writable: true, configurable: true })
  }

  /**
   * @param {import('./base_model.js').BaseModel} owner a stored model of the class that declares it
   * @returns {Promise<import('./base_model.js').BaseModel[]>} the models pointing at it, sorted by `order` when given
   */
  async #readFor (owner) {
    const models = await this.#model().search(this.#conditionsFor(owner))
    return this.#order === null ? models : models.toSorted((one, other) => compare(one[this.#order], other[this.#order]))
  }

  /**
   * Destroys the owner's associated models when it is dependent; nothing otherwise.
   *
   * @param {import('./base_model.js').BaseModel} owner a model just destroyed
   * @returns {Promise<void>}
   */
  async runOn (owner) {
    if (this.#dependent !== DEPENDENT_DESTROY) return

    const models = await this.#readFor(owner)
    await Promise.all(models.map(model => model.destroy()))
  }

  /**
   * Validates the declaration: the owner is stored, has no method or
   * attribute of the association's name, gives a foreign key or `as` but not both, and the
   * associated model declares the attributes it names; `dependent` is
   * `'destroy'` when given. The associated model is read here, the first time
   * the owner is built, when both modules are loaded.
   *
   * @param {import('./definition.js').ModelDefinition} definition the owner's definition, which raises the error
   * @throws {import('../declarations/index.js').DeclarationError} naming the owner and the association
   */
  validateDeclaration (definition) {
    this.#ownerMustBeStored(definition)
    this.#nameMustBeFree(definition)
    this.#keyMustBeOneOrTheOther(definition)
    this.#attributesMustBeDeclared(definition)
    this.#dependentMustBeKnown(definition)
  }

  /**
   * @param {import('./base_model.js').BaseModel} owner
   * @returns {Record<string, unknown>} what the associated models' attributes equal when they point at the owner
   */
  #conditionsFor (owner) {
    if (this.#foreignKey !== null) return { [this.#foreignKey]: owner.id }

    return { [`${this.#as}Type`]: owner.constructor.definition.storeName, [`${this.#as}Id`]: owner.id }
  }

  /** @returns {string[]} the associated model's attributes it names */
  get #attributeNames () {
    const keys = this.#foreignKey === null ? [`${this.#as}Type`, `${this.#as}Id`] : [this.#foreignKey]
    return this.#order === null ? keys : [...keys, this.#order]
  }

  #ownerMustBeStored (definition) {
    if (definition.storeName === null) this.#fail(definition, 'the model is not stored; declare its store with this.storedIn(name)')
  }

  #nameMustBeFree (definition) {
    if (definition.owner.prototype[this.#name] !== this.#reader) this.#fail(definition, 'the model has a method of that name')
    // An attribute is set on each model, so it would hide the method.
    if (definition.declaresField(this.#name)) this.#fail(definition, 'the model has an attribute of that name')
  }

  #keyMustBeOneOrTheOther (definition) {
    if ((this.#foreignKey === null) === (this.#as === null)) this.#fail(definition, 'give either foreignKey or as')
  }

  #attributesMustBeDeclared (definition) {
    const model = this.#model()
    this.#attributeNames
      .filter(name => !model.definition.declaresField(name))
      .forEach(name => this.#fail(definition, `${model.name} has no attribute "${name}"`))
  }

  #dependentMustBeKnown (definition) {
    if (this.#dependent !== null && this.#dependent !== DEPENDENT_DESTROY) {
      this.#fail(definition, `dependent "${this.#dependent}" is not "${DEPENDENT_DESTROY}"`)
    }
  }

  #fail (definition, message) {
    definition.raiseDslDeclarationErrorWith(`hasMany ${this.#name}: ${message}`)
  }
}

/**
 * @param {unknown} one
 * @param {unknown} other
 * @returns {number} negative when `one` comes first, positive when `other` does, 0 when they are equal
 */
function compare (one, other) {
  if (one < other) return -1
  return one > other ? 1 : 0
}
