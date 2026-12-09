import { nothing } from 'lit-html'
import { html, unsafeStatic } from 'lit-html/static.js'
import * as Attributes from '../attributes/index.js'
import { AttributeError } from '../errors.js'
import { ClassList } from './class_list.js'
import * as LitDirectives from './lit_directives/index.js'

// Lower case letters and digits, with single dashes for custom elements
// (`yo-icon`): nothing that could close the tag or add an attribute.
const TAG_NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/

/** Elements that have no content and no closing tag. */
const VOID_ELEMENTS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta',
  'source', 'track', 'wbr'
])

/**
 * @typedef {object} HtmlTagOptions
 * @property {string} tag a plain tag name, such as `button` or `yo-icon`
 * @property {ClassList} [classes]
 * @property {Attributes.List} [attributes] HTML, ARIA, data and Stimulus attributes
 * @property {Record<string, unknown>} [properties] JS properties set on the
 *   element, never written as attributes; built-in DOM properties are refused
 * @property {import('lit-html/directive.js').DirectiveResult} [directive] one
 *   more lit element directive, placed on the element next to the tag's own
 *   attributes and properties. It must not write what they write: a
 *   component's element is a tag with nothing but its directive, which
 *   writes the attributes and the content itself.
 */

/**
 * The same options as plain values, for `HtmlTag.from` and `HtmlTag#merge`.
 *
 * @typedef {object} HtmlTagArguments
 * @property {string} [id]
 * @property {import('./class_list.js').ClassInput} [classes]
 * @property {Record<string, unknown>} [attributes] HTML attribute name → value
 * @property {Record<string, unknown>} [aria] ARIA attribute key (`busy`) → value
 * @property {Record<string, unknown>} [data] data attribute key (`testId`) → value
 * @property {import('../attributes/base_attribute.js').BaseAttribute[]} [stimulus]
 *   Stimulus attributes (`Attributes.Stimulus.*`), added after the others
 * @property {Record<string, unknown>} [properties]
 */

/**
 * One HTML element: its tag, classes, attributes and JS properties. Its only
 * job is `render(content)`, which returns a lit template; every value is
 * written through lit bindings, and only the checked tag name is part of the
 * template's markup.
 *
 * Immutable: `merge` returns a new tag.
 *
 * @example
 * HtmlTag.from({ tag: 'button', id: 'start-download', classes: 'tw:yo-button', attributes: { type: 'button' }, aria: { busy: false } })
 *   .merge({ classes: { 'tw:w-full': true } })
 *   .render(html`Download`)
 * // <button class="tw:yo-button tw:w-full" id="start-download" type="button" aria-busy="false">Download</button>
 */
export class HtmlTag {
  /** @type {string} */
  #tag
  /** @type {ClassList} */
  #classes
  /** @type {Attributes.List} */
  #attributes
  /** @type {Readonly<Record<string, unknown>>} */
  #properties
  /** @type {import('lit-html/directive.js').DirectiveResult | typeof nothing} */
  #directive

  /**
   * @param {HtmlTagOptions} options
   * @throws {AttributeError} when the tag is not a plain tag name
   */
  constructor ({ tag, classes = ClassList.from(), attributes = new Attributes.List(), properties = {}, directive = nothing }) {
    if (!TAG_NAME.test(tag)) {
      throw new AttributeError({ message: `tag name "${tag}" is not a plain HTML tag name`, tag })
    }
    this.#tag = tag
    this.#classes = classes
    this.#attributes = attributes
    this.#properties = Object.freeze({ ...properties })
    this.#directive = directive
  }

  /**
   * Builds an HtmlTag from plain values.
   *
   * @param {HtmlTagArguments & { tag: string }} args
   * @returns {HtmlTag}
   * @throws {AttributeError} when the tag, an attribute name or an attribute value is invalid
   */
  static from ({ tag, classes, properties, ...attributes }) {
    return new HtmlTag({
      tag,
      classes: ClassList.from(classes),
      attributes: new Attributes.List(buildAttributes(attributes)),
      properties
    })
  }

  /**
   * Returns a new HtmlTag with `changes` on top of this one: classes and
   * attributes are merged, the last word winning (`null` or `false`
   * switches one off), and properties are merged by name.
   *
   * @param {HtmlTagArguments} changes
   * @returns {HtmlTag}
   * @throws {AttributeError} when an attribute name or value is invalid
   */
  merge ({ classes, properties, ...attributes }) {
    return new HtmlTag({
      tag: this.#tag,
      classes: this.#classes.merge(classes),
      attributes: this.#attributes.merge(buildAttributes(attributes)),
      properties: { ...this.#properties, ...properties },
      directive: this.#directive
    })
  }

  /**
   * The attributes written on the element, classes included, as the
   * attribute name → value map `render()` writes: `null` leaves an attribute
   * out.
   *
   * @returns {Record<string, string | null>}
   */
  get domAttributes () {
    return { class: this.#classes.toString() || null, ...this.#attributes.toObject() }
  }

  /**
   * Renders the element with `content` inside it, and the tag's directive on
   * it, if it has one. Void elements (`img`, `input`, …) are rendered
   * without content or closing tag. An element with a directive and no
   * content (a component's, whose directive renders inside it) gets a
   * template of its own.
   *
   * @param {unknown} [content] anything lit renders in a child position
   * @returns {import('lit-html').TemplateResult}
   */
  render (content = nothing) {
    // The tag name is the only text that goes into the template's markup
    // rather than through a binding; the constructor checked it.
    const tag = unsafeStatic(this.#tag)
    const attributes = LitDirectives.setAttributes(this.domAttributes)
    const properties = LitDirectives.setProperties(this.#properties)
    if (VOID_ELEMENTS.has(this.#tag)) return html`<${tag} ${attributes} ${properties} ${this.#directive}>`
    // No child part: lit then never reuses a plain element of the same tag for a component, whose directive
    // would render into an element the plain template's child part still clears.
    if (this.#directive !== nothing && content === nothing) return html`<${tag} ${attributes} ${properties} ${this.#directive}></${tag}>`
    return html`<${tag} ${attributes} ${properties} ${this.#directive}>${content}</${tag}>`
  }
}

/**
 * @param {Pick<HtmlTagArguments, 'id' | 'attributes' | 'aria' | 'data' | 'stimulus'>} args
 * @returns {import('../attributes/base_attribute.js').BaseAttribute[]}
 */
function buildAttributes ({ id, attributes = {}, aria = {}, data = {}, stimulus = [] }) {
  const html = id === undefined ? attributes : { id, ...attributes }
  return [
    ...Object.entries(html).map(([name, value]) => new Attributes.Html(name, value)),
    ...Object.entries(aria).map(([key, value]) => new Attributes.Aria(key, value)),
    ...Object.entries(data).map(([key, value]) => new Attributes.Data(key, value)),
    ...stimulus
  ]
}
