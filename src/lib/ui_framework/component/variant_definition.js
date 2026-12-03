import { ValueTypes } from '../attributes/definitions/stimulus/index.js'

// The keys of a yes/no variant, which the caller passes as a boolean.
const YES_NO_KEYS = ['false', 'true']

/**
 * One variant a component declares with `this.variants(name, classesByKey, { default })`:
 * a named choice between keys, each with the classes it adds to the
 * component's element. A variant is also a Stimulus value of the same name,
 * limited to its keys. A variant whose keys are exactly `false` and `true`
 * is a yes/no variant: its value is a Boolean.
 *
 * @example
 * const size = new VariantDefinition('size', { small: 'tw:h-7', medium: 'tw:h-9' }, { default: 'medium' })
 * size.allowed            // ['small', 'medium']
 * size.classesFor('small') // 'tw:h-7'
 *
 * const busy = new VariantDefinition('busy', { false: '', true: 'tw:opacity-60' }, { default: false })
 * busy.type    // ValueTypes.Boolean
 * busy.allowed // [false, true]
 */
export class VariantDefinition {
  /** @type {string} */
  #name
  /** @type {Record<string, string>} */
  #classesByKey
  /** @type {unknown} */
  #default

  /**
   * @param {string} name the variant's camelCase name, also the name of its value
   * @param {Record<string, string>} classesByKey key → the classes it adds
   * @param {{ default: string | boolean }} options the key chosen when the caller passes none
   */
  constructor (name, classesByKey, { default: defaultKey }) {
    this.#name = name
    this.#classesByKey = { ...classesByKey }
    this.#default = defaultKey
  }

  /** @returns {string} */
  get name () {
    return this.#name
  }

  /** @returns {unknown} the default key, as declared */
  get default () {
    return this.#default
  }

  /** @returns {import('../attributes/definitions/stimulus/value_definitions.js').StimulusValueType} Boolean for a yes/no variant, String otherwise */
  get type () {
    return this.#isYesNo ? ValueTypes.Boolean : ValueTypes.String
  }

  /** @returns {(string | boolean)[]} the values a caller may pass: the keys, or false and true */
  get allowed () {
    return this.#isYesNo ? [false, true] : Object.keys(this.#classesByKey)
  }

  /**
   * @param {string | boolean} value one of `allowed`
   * @returns {string} the classes that key adds
   */
  classesFor (value) {
    return this.#classesByKey[String(value)]
  }

  get #isYesNo () {
    const keys = Object.keys(this.#classesByKey)
    return keys.length === YES_NO_KEYS.length && YES_NO_KEYS.every(key => keys.includes(key))
  }
}
