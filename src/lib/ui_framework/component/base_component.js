import { Controller } from '@hotwired/stimulus'
import { nothing } from 'lit-html'
import { HtmlTag } from '../html/html_tag.js'
import { componentDirective, componentDirectiveOf } from '../html/lit/directives/component_directive.js'
import { componentHtmlTagFor } from './html_tag.js'
import { ComponentRenderArguments } from './render_arguments.js'
import { ComponentDefinitionDsl } from './mixins/component_definition_dsl.js'
import { extend } from '../../declarations/index.js'

/**
 * The base class of every YoLeo component: a Stimulus controller that reads
 * the definition its `static {}` block declares (with the
 * ComponentDefinitionDsl mixin) and renders itself from it. A
 * parent places it in its template with `render()`. See
 * docs/design/components.md.
 *
 * Its identifier comes from its file path and is set when it is registered
 * (#32), which then validates its definition: `Button.definition.validate()`.
 * Until then, rendering it raises a DeclarationError.
 *
 * @example
 * Button.render({ size: 'small', slots: { default: 'Download' }, actions: { press: this.boundMethodToChildComponent('start') } })
 */
export class BaseComponent extends Controller {
  static {
    extend(this, ComponentDefinitionDsl)
  }

  /** @type {ReturnType<typeof componentDirectiveOf>} the directive that writes this component's element */
  #directive

  /**
   * The component's element, for a parent's template, with its `template()`
   * inside: the component lives on it, with no wrapper. Rendering a parent
   * renders its children too, in one pass, before Stimulus connects them.
   * Its HtmlTag is built in layers, the caller's arguments last (see
   * html_tag.js). Props and slots are never written as attributes:
   * the template reads them.
   *
   * The element is written by a directive that keeps it up to date: when the
   * parent renders again with new arguments, and when one of the component's
   * values changes (see ../html/lit/directives/component_directive.js).
   *
   * @param {import('./render_arguments.js').PassedRenderArguments} [passed]
   * @returns {import('lit-html').TemplateResult}
   * @throws {import('../errors.js').ArgumentError} when the caller passes something the component does not declare, or a value it
   *   refuses, including in a slot typed to a component, which its template renders
   * @throws {import('../../declarations/index.js').DeclarationError} when the component is not registered yet
   */
  static render (passed = {}) {
    const renderArguments = new ComponentRenderArguments(this, passed)
    // The template renders the typed slots, which validates their options: run here, a caller's mistake raises
    // in the caller's render, before anything is written, rather than while lit writes the caller's element. The
    // directive gives the element its id later: a stand-in, never written, lets the template build ids from it.
    if (this.definition.slotDeclarations.some(({ name, component }) => component && hasContentIn(renderArguments.slots[name]))) {
      this.template.call(renderArguments.withId(renderArguments.id ?? `${this.identifier}-validation`))
    }
    const htmlTag = componentHtmlTagFor(this, renderArguments)
    // A tag with nothing but the directive: the directive writes its attributes and content.
    return new HtmlTag({ tag: renderArguments.tag, directive: componentDirective(this, passed, renderArguments, htmlTag) }).render()
  }

  /**
   * What goes inside the component's element: nothing by default. It runs
   * with `this` set to the render arguments, not to a component instance,
   * so it reads every value, variant and prop by name, the slots and the id:
   *
   * @example
   * static template () {
   *   return html`<span id="${this.id}-label">${this.slots.default.render()}</span>${this.busy ? Spinner.render() : nothing}`
   * }
   *
   * @this {ComponentRenderArguments}
   * @returns {unknown} anything lit renders in a child position
   */
  static template () {
    return nothing
  }

  /**
   * Created by Stimulus the first time the component connects to an element.
   * Links the component to the directive that writes its element, and wraps
   * every value's `<name>ValueChanged`, whether the component defines it or
   * not: the directive renders the element again first, then the component's
   * own callback runs, with the element up to date (or, when it couldn't be
   * rendered, as it was; see #refresh).
   *
   * @param {import('@hotwired/stimulus').Context} context
   */
  constructor (context) {
    super(context)
    this.#directive = componentDirectiveOf(this.element)
    this.#directive?.attach(this)
    this.#directive?.valueNames.forEach(name => {
      const callback = `${name}ValueChanged`
      const own = this[callback]
      this[callback] = (...args) => {
        this.#refresh()
        own?.apply(this, args)
      }
    })
  }

  /**
   * The props the parent passed last, for the component's actions and
   * callbacks: `start () { download(this.props.page) }`. Its template reads
   * them by name instead (`this.page`). Empty for an element no parent's
   * template rendered.
   *
   * @returns {Record<string, unknown>}
   */
  get props () {
    return this.#directive?.props ?? {}
  }

  /**
   * Renders the element again with the current values. A failure (a rule of
   * the component's that a value breaks, an error in its template) has no
   * caller to raise to, since Stimulus reports value changes from a
   * MutationObserver: it goes to Stimulus's error handler, with the
   * component and its element, as an error in an action does, and the
   * element keeps its last render.
   */
  #refresh () {
    try {
      this.#directive.refresh(this.#currentValues())
    } catch (error) {
      this.context.handleError(error, 'rendering the component again')
    }
  }

  /** @returns {Record<string, unknown>} the current value of every value and variant, by name */
  #currentValues () {
    return Object.fromEntries(this.#directive.valueNames.map(name => [name, this[`${name}Value`]]))
  }
}

/**
 * @param {import('./slots/slot.js').Slot | import('./slots/slot.js').Slot[]} slot a slot, or a `rendersMany`'s parts
 * @returns {boolean} whether the caller passed something in it
 */
function hasContentIn (slot) {
  return [slot].flat().some(part => part.hasContent)
}
