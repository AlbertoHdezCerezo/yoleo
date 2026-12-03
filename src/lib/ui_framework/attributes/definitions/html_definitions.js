import { AttributeError } from '../../errors.js'
import { BaseAttributeDefinition } from './base_attribute_definition.js'

/**
 * HTML boolean attributes: written present (`""`) or absent, never "false".
 * From the HTML Living Standard's attribute index.
 */
const BOOLEAN_ATTRIBUTES = new Set([
  'allowfullscreen', 'alpha', 'async', 'autofocus', 'autoplay', 'checked',
  'controls', 'default', 'defer', 'disabled', 'formnovalidate', 'hidden',
  'inert', 'ismap', 'itemscope', 'loop', 'multiple', 'muted', 'nomodule',
  'novalidate', 'open', 'playsinline', 'readonly', 'required', 'reversed',
  'selected', 'shadowrootclonable', 'shadowrootcustomelementregistry',
  'shadowrootdelegatesfocus', 'shadowrootserializable'
])

const NAME = /^[a-z][a-z0-9]*(?:[-_.:][a-z0-9]+)*$/

/**
 * Names that are not plain HTML attributes, each with what to use instead.
 *
 * @type {[(name: string) => boolean, (name: string) => string][]}
 */
const RESERVED = [
  [name => name === 'class' || name === 'style', name => `"${name}" cannot be set as an HTML attribute; use classes`],
  [name => name.startsWith('aria-'), name => `"${name}" cannot be set as an HTML attribute; use an AriaAttribute`],
  [name => name.startsWith('data-'), name => `"${name}" cannot be set as an HTML attribute; use a DataAttribute`],
  [name => name.startsWith('on'), name => `"${name}" is an event handler attribute and cannot be set; use a Stimulus action`]
]

/**
 * What a plain HTML attribute accepts as its value, and how the value is
 * written in the DOM.
 *
 * `BaseHtmlDefinition.for(name)` returns the definition for a lower-case
 * attribute name: boolean attributes (`disabled`, `hidden`, …) are written
 * present or absent, every other attribute as text. Invalid names, `class`,
 * `style`, `aria-*`, `data-*` and event handlers (`on*`) are refused.
 */
export class BaseHtmlDefinition extends BaseAttributeDefinition {
  /**
   * @param {string} name the attribute name, in lower case
   * @returns {BaseHtmlDefinition}
   * @throws {AttributeError} when the name is not a valid attribute name or belongs to another kind of attribute
   */
  static for (name) {
    if (!NAME.test(name)) {
      throw new AttributeError({ message: `"${name}" is not a valid HTML attribute name`, attribute: name })
    }
    const reserved = RESERVED.find(([matches]) => matches(name))
    if (reserved) throw new AttributeError({ message: reserved[1](name), attribute: name })
    return BOOLEAN_ATTRIBUTES.has(name) ? BOOLEAN : TEXT
  }
}

/** A boolean attribute: present (`""`) when the value is truthy, absent when falsy. */
class BooleanHtmlDefinition extends BaseHtmlDefinition {
  coerceValue (value) {
    return value ? '' : null
  }
}

/** Any other attribute: the value as text (`false` → `"false"`, `-1` → `"-1"`). */
class TextHtmlDefinition extends BaseHtmlDefinition {
  coerceValue (value) {
    return String(value)
  }
}

const BOOLEAN = new BooleanHtmlDefinition()
const TEXT = new TextHtmlDefinition()
