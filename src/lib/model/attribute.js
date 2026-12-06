/**
 * The types an attribute can declare. Times are ISO 8601 strings.
 *
 * @typedef {StringConstructor | NumberConstructor | BooleanConstructor | ArrayConstructor | ObjectConstructor} AttributeType
 */

// Only what survives a round trip through the vault: no NaN or Infinity, no class instances.
const VALUE_IS_OF_TYPE = new Map([
  [String, value => typeof value === 'string'],
  [Number, value => Number.isFinite(value)],
  [Boolean, value => typeof value === 'boolean'],
  [Array, value => Array.isArray(value)],
  [Object, value => isPlainObject(value)]
])

// What an attribute without a declared default starts as.
const EMPTY_VALUES = new Map([
  [Array, () => []],
  [Object, () => ({})]
])

const RULES = {
  required: 'required',
  type: 'type',
  in: 'in'
}

/**
 * One declared attribute of a model (or of an event): its name, its type,
 * whether it is required, its allowed values and the default it starts with,
 * and its built-in rules, `required`, `type` and `in`.
 *
 * @example
 * const status = new Attribute('status', String, { in: ['queued', 'running'], default: 'queued' })
 * status.initialValue            // 'queued'
 * status.rulesBrokenBy('paused') // ['in']
 */
export class Attribute {
  /** @type {string} */
  #name
  /** @type {AttributeType} */
  #type
  /** @type {boolean} */
  #required
  /** @type {unknown} */
  #default
  /** @type {unknown[] | undefined} */
  #allowed

  /**
   * @param {string} name
   * @param {AttributeType} type
   * @param {object} [options]
   * @param {boolean} [options.required] whether `null`, `undefined` and `''` break it
   * @param {unknown} [options.default] the value it starts with, or a function returning a fresh one each time;
   *   without it, `null`, or `[]` for `Array` and `{}` for `Object`
   * @param {unknown[]} [options.in] the only values allowed (an enum)
   */
  constructor (name, type, { required = false, default: defaultValue, in: allowed } = {}) {
    this.#name = name
    this.#type = type
    this.#required = required
    this.#default = defaultValue
    this.#allowed = allowed
  }

  /** @returns {string} */
  get name () {
    return this.#name
  }

  /** @returns {unknown} the value the attribute starts with, built fresh on each call */
  get initialValue () {
    if (typeof this.#default === 'function') return this.#default()
    return this.#default ?? EMPTY_VALUES.get(this.#type)?.() ?? null
  }

  /**
   * Runs the built-in rules on a value, in order: `required`, `type`, `in`.
   * A value that breaks `required` is not checked further. `type` and `in`
   * accept a value that is not there (`null` or `undefined`): whether it
   * must be is `required`'s job.
   *
   * @param {unknown} value
   * @returns {string[]} the names of the rules the value breaks, in order
   */
  rulesBrokenBy (value) {
    if (this.#required && isBlank(value)) return [RULES.required]
    if (isMissing(value)) return []

    return [
      ...(VALUE_IS_OF_TYPE.get(this.#type)(value) ? [] : [RULES.type]),
      ...(!this.#allowed || this.#allowed.includes(value) ? [] : [RULES.in])
    ]
  }

  /**
   * Validates the declaration itself: its type is one of the supported ones,
   * and its default, when it declares one, is one of its allowed values.
   *
   * @param {import('../declarations/index.js').BaseDefinition} definition the definition declaring it, which raises the error
   * @throws {import('../declarations/index.js').DeclarationError} naming the owner and the attribute
   */
  validateDeclaration (definition) {
    this.#typeMustBeSupported(definition)
    this.#defaultMustBeOneOfTheAllowedValues(definition)
  }

  #typeMustBeSupported (definition) {
    if (!VALUE_IS_OF_TYPE.has(this.#type)) {
      this.#fail(definition, 'its type is not one of String, Number, Boolean, Array or Object')
    }
  }

  #defaultMustBeOneOfTheAllowedValues (definition) {
    if (this.#default !== undefined && this.#allowed && !this.#allowed.includes(this.initialValue)) {
      this.#fail(definition, 'its default is not one of its allowed values')
    }
  }

  #fail (definition, message) {
    definition.raiseDslDeclarationErrorWith(`attribute "${this.#name}": ${message}`)
  }
}

/**
 * A plain object, from any realm (an extension context, a test's VM): its
 * prototype is `Object.prototype` or `null`. Arrays, dates and class
 * instances are not.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
function isPlainObject (value) {
  if (typeof value !== 'object' || value === null) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === null || Object.getPrototypeOf(prototype) === null
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
function isMissing (value) {
  return value === null || value === undefined
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
function isBlank (value) {
  return isMissing(value) || value === ''
}
