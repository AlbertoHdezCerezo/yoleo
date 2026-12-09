import { IncompatibleValueError, describe } from '../../../../errors.js'
import { BaseStimulusDefinition } from '../base_stimulus_definition.js'

/**
 * Stimulus's rules for `data-<identifier>-<name>-value`, for one of the
 * value types it supports: which values match the type, and how to
 * serialize them so Stimulus reads them back unchanged instead of as
 * something else. Each type is a subclass, used through its one instance in
 * StimulusValueTypes.
 *
 * Subclasses implement `typeName`, `nativeType`, `emptyValue()`,
 * `matches(value)` and `serialize(value)`.
 */
export class BaseStimulusValueType extends BaseStimulusDefinition {
  /**
   * @abstract
   * @returns {string} the type's name, as Stimulus names it (`Boolean`)
   */
  get typeName () {
    throw new TypeError(`${this.constructor.name} must implement get typeName()`)
  }

  /**
   * @abstract
   * @returns {Function} the native constructor Stimulus reads the value's type from, in `static values`
   */
  get nativeType () {
    throw new TypeError(`${this.constructor.name} must implement get nativeType()`)
  }

  /**
   * @abstract
   * @returns {unknown} the type's empty value, a new one on every call: a value declared without a default starts from it
   */
  emptyValue () {
    throw new TypeError(`${this.constructor.name} must implement emptyValue()`)
  }

  /**
   * @abstract
   * @param {unknown} value
   * @returns {boolean} whether the value matches this type
   */
  matches (value) {
    throw new TypeError(`${this.constructor.name} must implement matches(value)`)
  }

  /**
   * @abstract
   * @param {any} value a value that matches this type
   * @returns {string} the text Stimulus reads back as the value
   */
  serialize (value) {
    throw new TypeError(`${this.constructor.name} must implement serialize(value)`)
  }

  /**
   * @param {unknown} value
   * @returns {string} the value serialized as the text Stimulus reads back
   * @throws {IncompatibleValueError} when the value does not match this type
   */
  coerceValue (value) {
    this.#validateMatches(value)
    return this.serialize(value)
  }

  #validateMatches (value) {
    if (this.matches(value)) return
    throw new IncompatibleValueError({
      message: `expects ${this.typeName}, got ${describe(value)}`,
      value
    })
  }
}
