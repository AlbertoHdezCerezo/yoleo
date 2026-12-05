import { Attribute } from './attribute.js'
import { ModelDefinition } from './definition.js'
import { ArgumentError } from './errors.js'

/** @type {WeakMap<Function, ModelDefinition>} */
const definitions = new WeakMap()

/**
 * The base class of YoLeo's data models, Rails-style: a model holds its
 * values and validates them, like a form object. Its `static {}` block
 * declares its attributes and its own rules. It does not store anything yet.
 * See docs/design/models.md.
 *
 * @example
 * class Download extends BaseModel {
 *   static {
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
 */
export class BaseModel {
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

  /** @type {Map<string, unknown>} attribute name → value */
  #values = new Map()
  /** @type {import('./errors.js').ValidationError[]} */
  #errors = []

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
    this.#keysMustBeAttributes(values)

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

  /** @returns {Record<string, unknown>} every attribute by name, as a plain object for the vault */
  toObject () {
    return Object.fromEntries(this.#values)
  }

  /** @returns {typeof BaseModel} */
  get #model () {
    return /** @type {typeof BaseModel} */ (this.constructor)
  }

  #keysMustBeAttributes (values) {
    Object.keys(values)
      .filter(key => !this.#model.definition.declares(key))
      .forEach(key => { throw new ArgumentError(`${this.#model.name}: "${key}" is not one of its attributes`) })
  }
}
