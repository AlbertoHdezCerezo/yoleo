import { Controller } from '@hotwired/stimulus'
import { nothing } from 'lit-html'
import * as Attributes from '../attributes/index.js'
import { ArgumentError, AttributeError } from '../errors.js'
import { HtmlTag } from '../html/html_tag.js'
import { ComponentRenderArguments } from './render_arguments.js'
import { StimulusControllerDefinitionDsl } from './mixins/stimulus_controller_definition_dsl.js'

// The identifier prefix every component shares; data-component leaves it out.
const IDENTIFIER_PREFIX = /^yo-/

/**
 * The base class of every YoLeo component: a Stimulus controller that reads
 * the definition its `static {}` block declares (with the
 * StimulusControllerDefinitionDsl mixin) and renders itself from it. A parent places
 * it in its template with `render()`. See docs/design/components.md.
 *
 * Its identifier comes from its file path and is set when it is registered
 * (#32), which then validates its definition: `Button.definition.validate()`.
 * Until then, rendering it raises a DeclarationError.
 *
 * @example
 * Button.render({ size: 'small', slots: { default: 'Download' }, actions: { press: this.boundMethodToChildComponent('start') } })
 */
export class Component extends Controller {
  static {
    Object.defineProperties(this, Object.getOwnPropertyDescriptors(StimulusControllerDefinitionDsl))
  }

  /**
   * The component's element, for a parent's template, with its `template()`
   * inside: the component lives on it, with no wrapper. Rendering a parent
   * renders its children too, in one pass, before Stimulus connects them.
   * The element is built in layers, the caller's arguments last:
   * 1. its identity, from the identifier: `data-component` and `data-controller`;
   * 2. its definition: classes, attributes, ARIA, data, variants and values,
   *    and its actions;
   * 3. the caller's id, classes, attributes, ARIA and data.
   *
   * Each action runs, on each of its events, the component's own method of
   * that name, then the caller's methods in the order passed. Props and slots
   * are handed over as the element's `yoProps` and `yoSlots` properties,
   * never as attributes.
   *
   * @param {import('./render_arguments.js').PassedRenderArguments} [passed]
   * @returns {import('lit-html').TemplateResult}
   * @throws {ArgumentError} when the caller passes something the component does not declare, or a value it refuses
   * @throws {import('../errors.js').DeclarationError} when the component is not registered yet
   */
  static render (passed) {
    const { definition, identifier } = this
    const renderArguments = new ComponentRenderArguments(this, passed)
    const content = this.template.call(renderArguments)
    try {
      return HtmlTag.from({
        tag: renderArguments.tag,
        classes: definition.classesFor(renderArguments),
        attributes: definition.attributesFor(renderArguments),
        aria: definition.ariaFor(renderArguments),
        data: { ...definition.dataFor(renderArguments), component: identifier.replace(IDENTIFIER_PREFIX, '') },
        stimulus: [
          new Attributes.Stimulus.Controller(identifier),
          ...definition.variants.map(variant => new Attributes.Stimulus.Value(identifier, variant.name, renderArguments[variant.name], variant.type)),
          ...definition.values
            .filter(value => renderArguments.values[value.name] !== undefined)
            .map(value => new Attributes.Stimulus.Value(identifier, value.name, renderArguments.values[value.name], value.type)),
          ...Component.#actionsFor(identifier, definition.actions, renderArguments.actions)
        ],
        properties: { yoProps: renderArguments.props, yoSlots: renderArguments.slots }
      }).merge({
        id: renderArguments.id,
        classes: renderArguments.classes,
        attributes: renderArguments.attributes,
        aria: renderArguments.aria,
        data: renderArguments.data
      }).render(content)
    } catch (error) {
      // the attribute classes know the rules of each name and value, but not which component they are rendered for
      if (!(error instanceof AttributeError)) throw error
      throw new ArgumentError({ message: `${identifier}: ${error.message}`, component: identifier, cause: error })
    }
  }

  /**
   * What goes inside the component's element: nothing by default. It runs
   * with `this` set to the render arguments, not to a component instance,
   * so it reads every value, variant and prop by name, the slots and the id:
   *
   * @example
   * static template () {
   *   return html`<span id="${this.id}-label">${this.slots.default}</span>${this.busy ? Spinner.render() : nothing}`
   * }
   *
   * @this {ComponentRenderArguments}
   * @returns {unknown} anything lit renders in a child position
   */
  static template () {
    return nothing
  }

  /**
   * Each declared action on each of its events: the component's own method of
   * that name, then the caller's methods in the order passed. Called on
   * Component itself, since a subclass can't reach a private static member.
   *
   * @param {string} identifier
   * @param {Record<string, string[]>} declared action name → its events
   * @param {Record<string, import('./render_arguments.js').BoundMethod | import('./render_arguments.js').BoundMethod[]>} passed
   * @returns {Attributes.Stimulus.Action[]}
   */
  static #actionsFor (identifier, declared, passed) {
    return Object.entries(declared).flatMap(([name, events]) => {
      const methods = [{ identifier, method: name }, ...[passed[name] ?? []].flat()]
      return events.flatMap(event => methods.map(bound => new Attributes.Stimulus.Action({ event, ...bound })))
    })
  }

  /**
   * Names one of this component's methods for a child's `actions`:
   * `Button.render({ actions: { press: this.boundMethodToChildComponent('start') } })`.
   *
   * @param {string} name
   * @returns {import('./render_arguments.js').BoundMethod}
   * @throws {ArgumentError} when the component has no method of that name
   */
  boundMethodToChildComponent (name) {
    if (name in Component.prototype || typeof this[name] !== 'function') {
      throw new ArgumentError({ message: `${this.identifier} has no method "${name}"`, component: this.identifier, method: name })
    }
    return { identifier: this.identifier, method: name }
  }
}
