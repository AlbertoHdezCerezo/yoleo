import { AttributeError } from '../errors.js'
import { BaseAttribute } from './base_attribute.js'

// camelCase (`testId`), kebab-case (`test-id`) or both
// (`yo-common--button-busy-value`): lower case after every dash.
const KEY = /^[a-z][a-zA-Z0-9]*(?:-+[a-z0-9][a-zA-Z0-9]*)*$/

/**
 * A `data-*` attribute. The key is the part after `data-`: camelCase keys
 * become kebab-case (`testId` → `data-test-id`), and kebab-case keys are kept
 * as they are, which lets subclasses (the Stimulus attributes) build names
 * such as `data-yo-common--button-busy-value`.
 *
 * Values are written as strings (`false` → `"false"`); `null` or `undefined`
 * leaves the attribute out.
 *
 * @example
 * new DataAttribute('testId', 'start').domAttributeName // 'data-test-id'
 * new DataAttribute('open', false).domAttributeValue    // 'false'
 */
export class DataAttribute extends BaseAttribute {
  /** @type {string} */
  #key
  /** @type {unknown} */
  #value

  /**
   * @param {string} key the name after `data-`, camelCase or kebab-case
   * @param {unknown} value written with String()
   * @throws {AttributeError} when the key is not a valid data attribute key
   */
  constructor (key, value) {
    super()
    if (!KEY.test(key)) {
      throw new AttributeError({
        message: `"${key}" is not a valid data attribute key; write it in camelCase (testId) or kebab-case (test-id)`,
        attribute: key
      })
    }
    this.#key = key
    this.#value = value ?? null
  }

  /** @returns {string} */
  get domAttributeName () {
    return `data-${this.#key.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}`
  }

  /** @returns {string | null} */
  get domAttributeValue () {
    return this.#value === null ? null : String(this.#value)
  }
}
