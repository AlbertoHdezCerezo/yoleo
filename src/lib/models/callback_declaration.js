/**
 * The moments of a model's life a callback runs at, Rails-style: around
 * every save, around the first save of a draft (create) or a later one
 * (update), and around destroying it.
 */
export const CALLBACK_MOMENTS = Object.freeze([
  'beforeSave', 'afterSave',
  'beforeCreate', 'afterCreate',
  'beforeUpdate', 'afterUpdate',
  'beforeDestroy', 'afterDestroy'
])

/**
 * One callback a model declares: the method of its own it runs, and the
 * moment it runs at. `save()` and `destroy()` run a model's callbacks in
 * declared order, awaiting each.
 *
 * @example
 * const callback = new CallbackDeclaration('beforeSave', 'stampUpdatedAt')
 * callback.moment            // 'beforeSave'
 * await callback.runOn(model) // await model.stampUpdatedAt()
 */
export class CallbackDeclaration {
  /** @type {string} */
  #moment
  /** @type {string} */
  #method

  /**
   * @param {string} moment one of `CALLBACK_MOMENTS`
   * @param {string} method the name of a method of the model's own
   */
  constructor (moment, method) {
    this.#moment = moment
    this.#method = method
  }

  /** @returns {string} the moment it runs at, one of `CALLBACK_MOMENTS` */
  get moment () {
    return this.#moment
  }

  /**
   * @param {object} model an instance of the model that declares it
   * @returns {Promise<void>} once the method, which may be async, has run
   */
  async runOn (model) {
    await model[this.#method]()
  }

  /**
   * Validates the declaration: the model defines the method.
   *
   * @param {import('./definition.js').ModelDefinition} definition the model's definition, which raises the error
   * @throws {import('../declarations/index.js').DeclarationError} naming the model and the method
   */
  validateDeclaration (definition) {
    if (typeof definition.owner.prototype[this.#method] !== 'function') {
      definition.raiseDslDeclarationErrorWith(`callback ${this.#moment} "${this.#method}": the model has no such method`)
    }
  }
}
