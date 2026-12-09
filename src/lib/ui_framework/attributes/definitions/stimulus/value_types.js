import { IncompatibleValueError, describe } from '../../../errors.js'
import { BaseStimulusDefinition } from './base_stimulus_definition.js'

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value))

/**
 * Stimulus's rules for `data-<identifier>-<name>-value`, for one of the
 * value types it supports: which values belong to the type, and how to
 * serialize them so Stimulus reads them back unchanged instead of as
 * something else.
 */
class StimulusValueDefinition extends BaseStimulusDefinition {
  /** @type {string} */
  #typeName
  /** @type {(value: unknown) => boolean} */
  #isOfType
  /** @type {(value: any) => string} */
  #serialize

  /**
   * @param {object} type
   * @param {string} type.typeName the type's name, as Stimulus calls it (`Boolean`), for error messages
   * @param {(value: unknown) => boolean} type.isOfType whether a value belongs to the type
   * @param {(value: any) => string} type.serialize the attribute text Stimulus reads back as that value
   */
  constructor ({ typeName, isOfType, serialize }) {
    super()
    this.#typeName = typeName
    this.#isOfType = isOfType
    this.#serialize = serialize
  }

  /**
   * @param {unknown} value
   * @returns {boolean} whether the value belongs to this type
   */
  isOfType (value) {
    return this.#isOfType(value)
  }

  /**
   * @param {unknown} value
   * @returns {string} the value serialized as the text Stimulus reads back
   * @throws {IncompatibleValueError} when the value does not belong to this type
   */
  coerceValue (value) {
    this.#validateMatchesType(value)
    return this.#serialize(value)
  }

  #validateMatchesType (value) {
    if (this.isOfType(value)) return
    throw new IncompatibleValueError({
      message: `expects ${this.#typeName}, got ${describe(value)}`,
      value
    })
  }
}

/** @typedef {StimulusValueDefinition} StimulusValueType */

/**
 * The five value types Stimulus supports, named as Stimulus names them.
 *
 * @type {Readonly<Record<'String' | 'Number' | 'Boolean' | 'Array' | 'Object', StimulusValueDefinition>>}
 */
export const StimulusValueTypes = Object.freeze({
  String: new StimulusValueDefinition({
    typeName: 'String',
    isOfType: (value) => typeof value === 'string',
    serialize: (value) => value
  }),
  Number: new StimulusValueDefinition({
    typeName: 'Number',
    isOfType: (value) => Number.isFinite(value),
    serialize: (value) => String(value)
  }),
  Boolean: new StimulusValueDefinition({
    typeName: 'Boolean',
    isOfType: (value) => typeof value === 'boolean',
    serialize: (value) => String(value)
  }),
  Array: new StimulusValueDefinition({
    typeName: 'Array',
    isOfType: (value) => Array.isArray(value),
    serialize: (value) => JSON.stringify(value)
  }),
  Object: new StimulusValueDefinition({
    typeName: 'Object',
    isOfType: (value) => isPlainObject(value),
    serialize: (value) => JSON.stringify(value)
  })
})
