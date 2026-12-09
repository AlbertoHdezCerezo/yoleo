import { AttributeError, describe } from '../../errors.js'
import { BaseAttributeDefinition } from './base_attribute_definition.js'

const ID = /^\S+$/

/**
 * What one ARIA attribute accepts as its value, and how the value is written
 * in the DOM.
 *
 * `BaseAriaDefinition.for(key)` returns the definition of one of the 46
 * non-deprecated states and properties of WAI-ARIA 1.2
 * (https://www.w3.org/TR/wai-aria-1.2/#state_prop_def). Left out on purpose:
 * the deprecated `grabbed` and `dropeffect`, and the attributes only in the
 * ARIA 1.3 draft (`braillelabel`, `brailleroledescription`, `description`).
 *
 * Subclasses implement `expectedValues` and `coerceValue(value, attributeName)`,
 * which returns the DOM string or raises `invalidValueError`.
 */
export class BaseAriaDefinition extends BaseAttributeDefinition {
  /**
   * @param {string} key the attribute name without `aria-`, such as `busy`
   * @returns {BaseAriaDefinition}
   * @throws {AttributeError} when the key is not a supported ARIA attribute
   */
  static for (key) {
    if (!Object.hasOwn(DEFINITIONS, key)) {
      throw new AttributeError({
        message: `"aria-${key}" is not a supported ARIA attribute name`,
        attribute: `aria-${key}`
      })
    }
    return DEFINITIONS[key]
  }

  /**
   * The valid values, in words, for error messages: `true or false`.
   *
   * @abstract
   * @returns {string}
   */
  get expectedValues () {
    throw new TypeError(`${this.constructor.name} must implement get expectedValues()`)
  }

  /**
   * The error every definition raises for a value it does not accept.
   *
   * @param {unknown} value
   * @param {string} attributeName
   * @returns {AttributeError}
   */
  invalidValueError (value, attributeName) {
    return new AttributeError({
      message: `"${attributeName}" expects ${this.expectedValues}, got ${describe(value)}`,
      attribute: attributeName,
      value
    })
  }
}

/** true or false, written "true"/"false". */
class BooleanAriaDefinition extends BaseAriaDefinition {
  get expectedValues () {
    return 'true or false'
  }

  coerceValue (value, attributeName) {
    if (typeof value === 'boolean') return String(value)
    throw this.invalidValueError(value, attributeName)
  }
}

/** true or false; undefined leaves the attribute out. */
class BooleanOrUndefinedAriaDefinition extends BooleanAriaDefinition {
  get expectedValues () {
    return 'true or false (undefined leaves it out)'
  }
}

/** true, false or "mixed". */
class TristateAriaDefinition extends BaseAriaDefinition {
  get expectedValues () {
    return 'true, false or "mixed"'
  }

  coerceValue (value, attributeName) {
    if (typeof value === 'boolean' || value === 'mixed') return String(value)
    throw this.invalidValueError(value, attributeName)
  }
}

/** One of a fixed list of tokens; booleans stand for the tokens "true" and "false". */
class TokenAriaDefinition extends BaseAriaDefinition {
  /** @type {readonly string[]} */
  #tokens

  /** @param {string[]} tokens */
  constructor (tokens) {
    super()
    this.#tokens = Object.freeze(tokens)
  }

  get expectedValues () {
    return `one of ${this.#tokens.join(', ')}`
  }

  coerceValue (value, attributeName) {
    if ((typeof value === 'string' || typeof value === 'boolean') && this.#tokens.includes(String(value))) {
      return String(value)
    }
    throw this.invalidValueError(value, attributeName)
  }
}

/** One or more tokens of a fixed list, as an array or a space-separated string. */
class TokenListAriaDefinition extends BaseAriaDefinition {
  /** @type {readonly string[]} */
  #tokens

  /** @param {string[]} tokens */
  constructor (tokens) {
    super()
    this.#tokens = Object.freeze(tokens)
  }

  get acceptsMultipleValues () {
    return true
  }

  get expectedValues () {
    return `one or more of ${this.#tokens.join(', ')}`
  }

  coerceValue (value, attributeName) {
    const tokens = toList(value)
    if (tokens?.every(token => this.#tokens.includes(token))) return tokens.join(' ')
    throw this.invalidValueError(value, attributeName)
  }
}

/** One element id. */
class IdAriaDefinition extends BaseAriaDefinition {
  get expectedValues () {
    return 'one element id'
  }

  coerceValue (value, attributeName) {
    if (typeof value === 'string' && ID.test(value)) return value
    throw this.invalidValueError(value, attributeName)
  }
}

/** One or more element ids, as an array or a space-separated string. */
class IdListAriaDefinition extends BaseAriaDefinition {
  get acceptsMultipleValues () {
    return true
  }

  get expectedValues () {
    return 'one or more element ids'
  }

  coerceValue (value, attributeName) {
    const ids = toList(value)
    if (ids) return ids.join(' ')
    throw this.invalidValueError(value, attributeName)
  }
}

/** An integer. */
class IntegerAriaDefinition extends BaseAriaDefinition {
  get expectedValues () {
    return 'an integer'
  }

  coerceValue (value, attributeName) {
    if (Number.isInteger(value)) return String(value)
    throw this.invalidValueError(value, attributeName)
  }
}

/** A finite number. */
class NumberAriaDefinition extends BaseAriaDefinition {
  get expectedValues () {
    return 'a number'
  }

  coerceValue (value, attributeName) {
    if (typeof value === 'number' && Number.isFinite(value)) return String(value)
    throw this.invalidValueError(value, attributeName)
  }
}

/** Any string. */
class StringAriaDefinition extends BaseAriaDefinition {
  get expectedValues () {
    return 'a string'
  }

  coerceValue (value, attributeName) {
    if (typeof value === 'string') return value
    throw this.invalidValueError(value, attributeName)
  }
}

/**
 * A non-empty list of whitespace-free strings from an array or a
 * space-separated string; undefined when the value is not one.
 *
 * @param {unknown} value
 * @returns {string[] | undefined}
 */
function toList (value) {
  const list = typeof value === 'string' ? value.split(/\s+/).filter(Boolean) : value
  if (!Array.isArray(list) || list.length === 0) return undefined
  return list.every(item => typeof item === 'string' && ID.test(item)) ? list : undefined
}

/** @type {Readonly<Record<string, BaseAriaDefinition>>} attribute key (without aria-) → its definition */
const DEFINITIONS = Object.freeze({
  // true/false
  atomic: new BooleanAriaDefinition(),
  busy: new BooleanAriaDefinition(),
  disabled: new BooleanAriaDefinition(),
  modal: new BooleanAriaDefinition(),
  multiline: new BooleanAriaDefinition(),
  multiselectable: new BooleanAriaDefinition(),
  readonly: new BooleanAriaDefinition(),
  required: new BooleanAriaDefinition(),

  // true/false/undefined
  expanded: new BooleanOrUndefinedAriaDefinition(),
  hidden: new BooleanOrUndefinedAriaDefinition(),
  selected: new BooleanOrUndefinedAriaDefinition(),

  // tristate
  checked: new TristateAriaDefinition(),
  pressed: new TristateAriaDefinition(),

  // tokens
  autocomplete: new TokenAriaDefinition(['inline', 'list', 'both', 'none']),
  current: new TokenAriaDefinition(['page', 'step', 'location', 'date', 'time', 'true', 'false']),
  haspopup: new TokenAriaDefinition(['false', 'true', 'menu', 'listbox', 'tree', 'grid', 'dialog']),
  invalid: new TokenAriaDefinition(['grammar', 'false', 'spelling', 'true']),
  live: new TokenAriaDefinition(['assertive', 'off', 'polite']),
  orientation: new TokenAriaDefinition(['horizontal', 'undefined', 'vertical']),
  relevant: new TokenListAriaDefinition(['additions', 'all', 'removals', 'text']),
  sort: new TokenAriaDefinition(['ascending', 'descending', 'none', 'other']),

  // one id
  activedescendant: new IdAriaDefinition(),
  details: new IdAriaDefinition(),
  errormessage: new IdAriaDefinition(),

  // a list of ids
  controls: new IdListAriaDefinition(),
  describedby: new IdListAriaDefinition(),
  flowto: new IdListAriaDefinition(),
  labelledby: new IdListAriaDefinition(),
  owns: new IdListAriaDefinition(),

  // integers
  colcount: new IntegerAriaDefinition(),
  colindex: new IntegerAriaDefinition(),
  colspan: new IntegerAriaDefinition(),
  level: new IntegerAriaDefinition(),
  posinset: new IntegerAriaDefinition(),
  rowcount: new IntegerAriaDefinition(),
  rowindex: new IntegerAriaDefinition(),
  rowspan: new IntegerAriaDefinition(),
  setsize: new IntegerAriaDefinition(),

  // numbers
  valuemax: new NumberAriaDefinition(),
  valuemin: new NumberAriaDefinition(),
  valuenow: new NumberAriaDefinition(),

  // strings
  keyshortcuts: new StringAriaDefinition(),
  label: new StringAriaDefinition(),
  placeholder: new StringAriaDefinition(),
  roledescription: new StringAriaDefinition(),
  valuetext: new StringAriaDefinition()
})
