/**
 * The types a field can declare. Times are ISO 8601 strings.
 *
 * @typedef {StringConstructor | NumberConstructor | BooleanConstructor | ArrayConstructor | ObjectConstructor} FieldType
 */

// Only what survives a round trip through the vault: no NaN or Infinity, no class instances.
const VALUE_IS_OF_TYPE = new Map([
  [String, value => typeof value === 'string'],
  [Number, value => Number.isFinite(value)],
  [Boolean, value => typeof value === 'boolean'],
  [Array, value => Array.isArray(value)],
  [Object, value => isPlainObject(value)]
])

// What a field without a declared default starts as.
const EMPTY_VALUES = new Map([
  [Array, () => []],
  [Object, () => ({})]
])

/** The names of a field's built-in rules, as `rulesBrokenBy` answers them. */
export const BUILT_IN_RULES = {
  required: 'required',
  type: 'type',
  in: 'in'
}

/**
 * One declared field of a class (a model's attribute, an event's field): its
 * name, its type, whether it is required, its allowed values, the default it
 * starts with, how a value given to it is normalised, and its built-in rules,
 * `required`, `type` and `in`.
 *
 * @example
 * const status = new Field('status', String, { in: ['queued', 'running'], default: 'queued' })
 * status.initialValue            // 'queued'
 * status.rulesBrokenBy('paused') // ['in']
 *
 * const site = new Field('site', String, { normalize: site => site.toLowerCase() })
 * site.normalized('ArXiv.org')   // 'arxiv.org'
 */
export class Field {
  /** @type {string} */
  #name
  /** @type {FieldType} */
  #type
  /** @type {boolean} */
  #required
  /** @type {unknown} */
  #default
  /** @type {unknown[] | undefined} */
  #allowed
  /** @type {((value: unknown) => unknown) | undefined} */
  #normalize

  /**
   * @param {string} name
   * @param {FieldType} type
   * @param {object} [options]
   * @param {boolean} [options.required] whether `null`, `undefined` and `''` break it
   * @param {unknown} [options.default] the value it starts with, or a function returning a fresh one each time;
   *   without it, `null`, or `[]` for `Array` and `{}` for `Object`
   * @param {unknown[]} [options.in] the only values allowed (an enum)
   * @param {(value: unknown) => unknown} [options.normalize] turns each value given to it into the one kept
   *   (`site => site.toLowerCase()`); never called with `null` or `undefined`
   */
  constructor (name, type, { required = false, default: defaultValue, in: allowed, normalize } = {}) {
    this.#name = name
    this.#type = type
    this.#required = required
    this.#default = defaultValue
    this.#allowed = allowed
    this.#normalize = normalize
  }

  /** @returns {string} */
  get name () {
    return this.#name
  }

  /** @returns {unknown} the value the field starts with, built fresh on each call */
  get initialValue () {
    if (typeof this.#default === 'function') return this.#default()
    return this.#default ?? EMPTY_VALUES.get(this.#type)?.() ?? null
  }

  /**
   * @param {Record<string, unknown>} values what an instance is built with, by field name
   * @returns {unknown} the field's value in `values`, its initial value otherwise, normalised
   */
  initialValueFrom (values) {
    return this.normalized(Object.hasOwn(values, this.#name) ? values[this.#name] : this.initialValue)
  }

  /**
   * Like Rails' `normalizes`: a value that is not there (`null` or
   * `undefined`) is kept as it is, so the normaliser can rely on one.
   *
   * @param {unknown} value a value given to the field
   * @returns {unknown} the value kept: `value` through the field's normaliser, or `value` itself without one
   */
  normalized (value) {
    if (this.#normalize === undefined || isMissing(value)) return value
    return this.#normalize(value)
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
    if (this.#required && isBlank(value)) return [BUILT_IN_RULES.required]
    if (isMissing(value)) return []

    return [
      ...(VALUE_IS_OF_TYPE.get(this.#type)(value) ? [] : [BUILT_IN_RULES.type]),
      ...(!this.#allowed || this.#allowed.includes(value) ? [] : [BUILT_IN_RULES.in])
    ]
  }

  /**
   * Validates the declaration itself: its type is one of the supported ones,
   * and its default, when it declares one, is one of its allowed values.
   *
   * @param {import('./base_definition.js').BaseDefinition} definition the definition declaring it, which raises the error
   * @throws {import('./errors.js').DeclarationError} naming the owner and the field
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
    definition.raiseDslDeclarationErrorWith(`field "${this.#name}": ${message}`)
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
