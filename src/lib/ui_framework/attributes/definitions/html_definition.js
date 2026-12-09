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
  [name => name.startsWith('on'), name => `"${name}" is an event handler attribute and cannot be set; use a Stimulus action`],
  [name => name === 'srcdoc', name => `"${name}" cannot be set: it renders a whole document from a string`]
]

const WEB_SCHEMES = ['https:', 'http:']
// The extension's own pages. Any extension's URL passes: another
// extension's page is not a way to run script in ours.
const EXTENSION_SCHEMES = ['chrome-extension:', 'moz-extension:']
const IMAGE_DATA_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']

// Resolves relative URLs, which take the scheme of the page they are on: an
// http(s) page or the extension's own. A URL that names its scheme keeps it,
// whatever the base.
const RELATIVE_URL_BASE = 'https://relative.invalid/'

/**
 * What a plain HTML attribute accepts as its value, and how the value is
 * written in the DOM.
 *
 * `BaseHtmlDefinition.for(name)` returns the definition for a lower-case
 * attribute name: boolean attributes (`disabled`, `hidden`, …) are written
 * present or absent, URL attributes (`href`, `src`, `action`, `formaction`)
 * accept only safe schemes, and every other attribute is written as text.
 * Invalid names, `class`, `style`, `aria-*`, `data-*`, event handlers
 * (`on*`) and `srcdoc` are refused.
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
    if (Object.hasOwn(URLS, name)) return URLS[name]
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

/**
 * A URL attribute: relative URLs, and absolute URLs whose scheme is in the
 * attribute's list. The value is parsed as the browser parses it, so tabs,
 * newlines, leading spaces and mixed case cannot hide a scheme such as
 * `javascript:`. Errors name the attribute and the scheme, never the whole
 * value, which may come from a web page or the cloud.
 */
class UrlHtmlDefinition extends BaseHtmlDefinition {
  /** @type {readonly string[]} */
  #schemes

  /** @param {string[]} schemes the accepted schemes, with their colon: `https:` */
  constructor (schemes) {
    super()
    this.#schemes = Object.freeze(schemes)
  }

  coerceValue (value, attributeName) {
    const url = String(value)
    const { protocol, pathname } = parse(url, attributeName)
    if (!this.#schemes.includes(protocol)) {
      throw new AttributeError({
        message: `"${attributeName}" does not accept the "${protocol}" scheme`,
        attribute: attributeName,
        scheme: protocol
      })
    }
    if (protocol === 'data:' && !IMAGE_DATA_TYPES.includes(mediaType(pathname))) {
      throw new AttributeError({
        message: `"${attributeName}" accepts the "data:" scheme only for ${IMAGE_DATA_TYPES.join(', ')}`,
        attribute: attributeName,
        scheme: protocol
      })
    }
    return url
  }
}

/**
 * @param {string} url
 * @param {string} attributeName
 * @returns {URL}
 * @throws {AttributeError} when the browser could not parse it either
 */
function parse (url, attributeName) {
  try {
    return new URL(url, RELATIVE_URL_BASE)
  } catch {
    throw new AttributeError({ message: `"${attributeName}" is not a valid URL`, attribute: attributeName })
  }
}

/**
 * The media type of a `data:` URL's path (`image/png;base64,…` → `image/png`).
 *
 * @param {string} pathname
 * @returns {string}
 */
function mediaType (pathname) {
  return pathname.split(/[;,]/)[0].trim().toLowerCase()
}

const BOOLEAN = new BooleanHtmlDefinition()
const TEXT = new TextHtmlDefinition()

/** @type {Readonly<Record<string, UrlHtmlDefinition>>} URL attribute → its definition */
const URLS = Object.freeze({
  href: new UrlHtmlDefinition([...WEB_SCHEMES, ...EXTENSION_SCHEMES, 'mailto:']),
  src: new UrlHtmlDefinition([...WEB_SCHEMES, ...EXTENSION_SCHEMES, 'blob:', 'data:']),
  action: new UrlHtmlDefinition([...WEB_SCHEMES, ...EXTENSION_SCHEMES]),
  formaction: new UrlHtmlDefinition([...WEB_SCHEMES, ...EXTENSION_SCHEMES])
})
