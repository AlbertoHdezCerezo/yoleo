import { ArgumentError, AttributeError } from '../../errors.js'
import { HtmlTag } from '../../html/html_tag.js'
import { ComponentStimulusAttributes, boundMethodOf } from '../stimulus_attributes.js'

/**
 * What a component's template builds with, as a mixin of instance members
 * for the object a template runs on (`this` in `static template()`): its
 * elements, their Stimulus attributes, and its methods for a child's
 * actions. The object it is attached to provides the component's
 * `identifier` and `definition`.
 *
 * Attach it to a class with `Object.defineProperties(Class.prototype,
 * Object.getOwnPropertyDescriptors(ComponentTemplateTools))`, which keeps its
 * getters as getters.
 *
 * @example
 * static template () {
 *   const list = this.htmlTag('ul', { stimulus: [this.stimulus.target('list'), this.stimulus.action('keydown', 'move')] })
 *   return html`${list.render(this.slots.items.map(item => item.render()))}
 *     ${Button.render({ slots: { default: 'Clear' }, actions: { press: this.boundMethodToChildComponent('clear') } })}`
 * }
 */
export const ComponentTemplateTools = {
  /**
   * An element to place inside the template. Its errors name the component.
   *
   * @example
   * this.htmlTag('p', { id: `${this.id}-hint`, classes: 'tw:text-xs' }).render(this.slots.hint.render())
   *
   * @param {string} name the tag name
   * @param {import('../../html/html_tag.js').HtmlTagArguments} [options]
   * @returns {HtmlTag}
   * @throws {ArgumentError} when the tag, an attribute name or an attribute value is invalid
   */
  htmlTag (name, options = {}) {
    try {
      return HtmlTag.from({ tag: name, ...options })
    } catch (error) {
      if (!(error instanceof AttributeError)) throw error
      throw new ArgumentError({ message: `${this.identifier}: ${error.message}`, component: this.identifier, cause: error })
    }
  },

  /**
   * Single Stimulus attributes for the elements of the template:
   * `this.stimulus.target(name)`, `.action(event, method, { target, options })`, `.param(name, value)`.
   *
   * @returns {ComponentStimulusAttributes}
   */
  get stimulus () {
    return new ComponentStimulusAttributes(this.identifier, this.definition)
  },

  /**
   * Names one of the component's methods for a child's `actions`:
   * `Button.render({ actions: { press: this.boundMethodToChildComponent('start') } })`.
   *
   * @param {string} name
   * @returns {import('../render_arguments.js').BoundMethod}
   * @throws {ArgumentError} when the component has no method of that name
   */
  boundMethodToChildComponent (name) {
    return boundMethodOf(this, name)
  },

  /**
   * A text of the component's translations, in the page's language (see
   * "Translations" in docs/design/components.md):
   * `this.t('sections.downloads')`, `this.t('sites', { count })`.
   *
   * @param {string} key dot-separated: `sections.downloads`
   * @param {Record<string, unknown>} [args] the arguments its text names; `count` picks a plural's text
   * @returns {string}
   * @throws {ArgumentError} when the component declares no translations
   * @throws {import('../../../i18n/index.js').I18nError} when they have no text at the key, or it needs an argument
   *   not given
   */
  t (key, args) {
    return this.definition.translate(key, args)
  }
}
