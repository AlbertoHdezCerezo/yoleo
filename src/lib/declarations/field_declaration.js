import { ValueIncludedInSetRule, ValueOfMatchingTypeRule, ValueRequiredRule } from '../validations/index.js'
import { Field } from './field.js'

/**
 * The types a field can declare: `ValueOfMatchingTypeRule.TYPES`. Times are ISO 8601 strings.
 *
 * @typedef {import('../validations/rules/value_of_matching_type_rule.js').ValueType} FieldType
 */

// What a field without a declared default starts as.
const EMPTY_VALUES = new Map([
  [Array, () => []],
  [Object, () => ({})]
])

/**
 * One field a class declares (a model's attribute, an event's field),
 * shared by every instance: its name, its type, whether it is required, its
 * allowed values, the default it starts with and how a value given to it is
 * normalised. Its `rules` check a value against those options; `fieldOf`
 * gives one instance's field, which applies them.
 *
 * @example
 * const status = new FieldDeclaration('status', String, { in: ['queued', 'running'], default: 'queued' })
 * status.initialValue               // 'queued'
 * status.fieldOf(download).errors() // [ValidationError { field: 'status', rule: 'in' }] for 'paused'
 *
 * const site = new FieldDeclaration('site', String, { normalize: site => site.toLowerCase() })
 * site.normalized('ArXiv.org')      // 'arxiv.org'
 */
export class FieldDeclaration {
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
    if (this.#normalize === undefined || value === null || value === undefined) return value
    return this.#normalize(value)
  }

  /**
   * @returns {import('../validations/index.js').BaseValidationRule[]} the rules its options declare, in the
   *   order they run: `required` when it is required, `type`, then `in` when it has allowed values
   */
  get rules () {
    return [
      ...(this.#required ? [new ValueRequiredRule()] : []),
      new ValueOfMatchingTypeRule(this.#type),
      ...(this.#allowed ? [new ValueIncludedInSetRule(this.#allowed)] : [])
    ]
  }

  /**
   * @param {object} subject an instance of the class that declares it, the field read as `subject.<name>`
   * @returns {Field} that instance's field
   */
  fieldOf (subject) {
    return new Field(this, subject[this.#name])
  }

  /**
   * Validates the declaration itself: its type is one of
   * `ValueOfMatchingTypeRule.TYPES`, and its default, when it declares one,
   * is one of its allowed values.
   *
   * @param {import('./base_definition.js').BaseDefinition} definition the definition declaring it, which raises the error
   * @throws {import('./errors.js').DeclarationError} naming the owner and the field
   */
  validateDeclaration (definition) {
    this.#typeMustBeSupported(definition)
    this.#defaultMustBeOneOfTheAllowedValues(definition)
  }

  #typeMustBeSupported (definition) {
    const { TYPES } = ValueOfMatchingTypeRule
    if (!TYPES.includes(this.#type)) this.#fail(definition, `its type is not one of ${TYPES.map(({ name }) => name).join(', ')}`)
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
