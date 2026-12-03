import { Controller } from '@hotwired/stimulus'
import { nothing, render } from 'lit-html'
import * as Attributes from '../attributes/index.js'
import { ArgumentError, AttributeError } from '../errors.js'
import { HtmlTag } from '../html/html_tag.js'
import { ComponentRenderArguments } from './render_arguments.js'
import { slotsFor } from './slots.js'
import { ComponentStimulusAttributes } from './stimulus_attributes.js'
import { StimulusControllerDefinitionDsl } from './mixins/stimulus_controller_definition_dsl.js'

// The identifier prefix every component shares; data-component leaves it out.
const IDENTIFIER_PREFIX = /^yo-/

// How many ids components have generated on this page, so each one is new.
let generatedIds = 0

/**
 * The base class of every YoLeo component: a Stimulus controller that reads
 * the definition its `static {}` block declares (with the
 * StimulusControllerDefinitionDsl mixin) and renders itself from it. A parent
 * places it in its template with `render()`; once connected, it renders
 * `template()` inside its element, and rebuilds both whenever a value or its
 * caller's arguments change. See docs/design/components.md.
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

  /** @type {typeof Component} the class registered with Stimulus, which holds the definition */
  #component
  /** @type {import('./render_arguments.js').PassedRenderArguments} what the caller passed to render() */
  #passed
  /** @type {Record<string, unknown> | undefined} this.slots, built again when the caller passes new arguments */
  #slots
  /** @type {ComponentStimulusAttributes | undefined} */
  #stimulus
  /** @type {Record<string, string | null>} the attributes the last update computed for the element */
  #previousAttributes = {}
  /** @type {boolean} rendered since it last connected */
  #rendered = false
  /** @type {boolean} */
  #connected = false

  /**
   * Created by Stimulus the first time the component connects to an element.
   * Takes the caller's arguments from the element, and wraps the callbacks
   * the framework needs (see #wrapCallbacks).
   *
   * @param {import('@hotwired/stimulus').Context} context
   */
  constructor (context) {
    super(context)
    // Stimulus registers a subclass of its own of the component, whose definition would be a new, unregistered copy.
    this.#component = Object.getPrototypeOf(this.constructor)
    this.#takeOverRenderArguments()
    this.#wrapCallbacks()
  }

  /**
   * The component's element, for a parent's template: the component lives on
   * it, with no wrapper. Built in layers, the caller's arguments last:
   * 1. its identity, from the identifier: `data-component` and `data-controller`;
   * 2. its definition: classes, attributes, ARIA, data, variants and values,
   *    and its actions;
   * 3. the caller's id, classes, attributes, ARIA and data.
   *
   * Each action runs, on each of its events, the component's own method of
   * that name, then the caller's methods in the order passed. The caller's
   * arguments are handed over as the element's `yoRenderArguments` property,
   * never as attributes: the component reads its props and slots there, and
   * rebuilds its element from them.
   *
   * @param {import('./render_arguments.js').PassedRenderArguments} [passed]
   * @returns {import('lit-html').TemplateResult}
   * @throws {ArgumentError} when the caller passes something the component does not declare, or a value it refuses
   * @throws {import('../errors.js').DeclarationError} when the component is not registered yet
   */
  static render (passed = {}) {
    const renderArguments = new ComponentRenderArguments(this, passed)
    return Component.#htmlTagFor(this, renderArguments, { withValues: true })
      .merge({ properties: { yoRenderArguments: passed } })
      .render()
  }

  /**
   * The element in its three layers. Its Stimulus values only when asked:
   * once the component is connected, Stimulus writes them itself. Called on
   * Component itself, since a subclass can't reach a private static member.
   *
   * @param {typeof Component} component
   * @param {ComponentRenderArguments} renderArguments
   * @param {{ withValues?: boolean }} [options]
   * @returns {HtmlTag}
   * @throws {ArgumentError} when an attribute name or value is refused
   */
  static #htmlTagFor ({ definition, identifier }, renderArguments, { withValues = false } = {}) {
    try {
      return HtmlTag.from({
        tag: renderArguments.tag,
        classes: definition.classesFor(renderArguments),
        attributes: definition.attributesFor(renderArguments),
        aria: definition.ariaFor(renderArguments),
        data: { ...definition.dataFor(renderArguments), component: identifier.replace(IDENTIFIER_PREFIX, '') },
        stimulus: [
          new Attributes.Stimulus.Controller(identifier),
          ...(withValues ? Component.#stimulusValuesFor({ definition, identifier }, renderArguments) : []),
          ...Component.#actionsFor(identifier, definition.actions, renderArguments.actions)
        ]
      }).merge({
        id: renderArguments.id,
        classes: renderArguments.classes,
        attributes: renderArguments.attributes,
        aria: renderArguments.aria,
        data: renderArguments.data
      })
    } catch (error) {
      // the attribute classes know the rules of each name and value, but not which component they are rendered for
      if (!(error instanceof AttributeError)) throw error
      throw new ArgumentError({ message: `${identifier}: ${error.message}`, component: identifier, cause: error })
    }
  }

  /**
   * Every variant's value, and the values the caller passed.
   *
   * @param {typeof Component} component
   * @param {ComponentRenderArguments} renderArguments
   * @returns {Attributes.Stimulus.Value[]}
   */
  static #stimulusValuesFor ({ definition, identifier }, renderArguments) {
    return [
      ...definition.variants.map(variant => new Attributes.Stimulus.Value(identifier, variant.name, renderArguments[variant.name], variant.type)),
      ...definition.values
        .filter(value => renderArguments.values[value.name] !== undefined)
        .map(value => new Attributes.Stimulus.Value(identifier, value.name, renderArguments.values[value.name], value.type))
    ]
  }

  /**
   * Each declared action on each of its events: the component's own method of
   * that name, then the caller's methods in the order passed.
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
   * What goes inside the component's element, rendered with lit-html when
   * the component connects and every time it updates. Nothing by default.
   *
   * @returns {unknown} anything lit renders in a child position
   */
  template () {
    return nothing
  }

  /** @returns {Record<string, unknown>} the props the caller passed */
  get props () {
    return this.#passed.props ?? {}
  }

  /**
   * Every declared slot by name: an unfilled `rendersOne` is `undefined`, an
   * unfilled `rendersMany` is `[]`. A slot typed to a component renders as
   * is, and `.render(extra)` renders it with extra options on top of the
   * caller's (see slots.js).
   *
   * @returns {Record<string, unknown>}
   * @throws {ArgumentError} when a typed slot's options are not valid for its component
   */
  get slots () {
    this.#slots ??= slotsFor(this.#component.definition, this.#passed.slots ?? {})
    return this.#slots
  }

  /**
   * Single Stimulus attributes for the elements of the template, with this
   * component's identifier: `this.stimulus.target(name)`,
   * `this.stimulus.action(event, method)`, `this.stimulus.param(name, value)`.
   *
   * @returns {ComponentStimulusAttributes}
   */
  get stimulus () {
    this.#stimulus ??= new ComponentStimulusAttributes(this, this.#component.definition.targets)
    return this.#stimulus
  }

  /**
   * An element to place inside the template. Its errors name this component.
   *
   * @example
   * this.htmlTag('div', { id: 'downloads-list', aria: { busy: true }, stimulus: [this.stimulus.target('list')] })
   *   .render(this.slots.items)
   *
   * @param {string} name the tag name
   * @param {import('../html/html_tag.js').HtmlTagArguments} [options]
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

  /**
   * Replaces the element's `yoRenderArguments` with an accessor, so a
   * parent's re-render that passes new arguments reaches the component.
   */
  #takeOverRenderArguments () {
    this.#passed = this.element.yoRenderArguments ?? {}
    Object.defineProperty(this.element, 'yoRenderArguments', {
      configurable: true,
      get: () => this.#passed,
      set: passed => this.#renderArgumentsChanged(passed)
    })
  }

  /**
   * Gives the element `<identifier>-<n>` as its id when it has none (the
   * caller gave none, or a re-render took the caller's away), so its
   * template and the declaration functions (`({ id }) => …`) can point at it
   * and at ids built from it.
   */
  #generateIdWhenMissing () {
    if (!this.element.id) this.element.id = `${this.identifier}-${++generatedIds}`
  }

  /**
   * Wraps, on this instance, `connect`, `disconnect` and every value's
   * `<name>ValueChanged`, so the framework's part runs first and the
   * component's own code after it, whether the component defines them or not.
   */
  #wrapCallbacks () {
    const wrap = (name, framework) => {
      const own = this[name]
      this[name] = (...args) => {
        framework()
        own?.apply(this, args)
      }
    }
    wrap('connect', () => this.#connect())
    wrap('disconnect', () => this.#disconnect())
    this.#component.definition.valueDeclarations.forEach(({ name }) => wrap(`${name}ValueChanged`, () => this.#valueChanged()))
  }

  // Stimulus calls every value's callback before connect(), each with the
  // values already in place: the first one renders, and connect() renders
  // only when there was none.
  #connect () {
    if (!this.#rendered) this.#update()
    this.#connected = true
  }

  #disconnect () {
    this.#connected = false
    this.#rendered = false
  }

  #valueChanged () {
    if (this.#connected || !this.#rendered) this.#update()
  }

  /**
   * @param {import('./render_arguments.js').PassedRenderArguments} passed
   */
  #renderArgumentsChanged (passed) {
    const previousProps = this.props
    this.#passed = passed
    this.#slots = undefined
    if (!this.#connected) return
    this.#update()
    if (typeof this.propsChanged === 'function' && propsDiffer(this.props, previousProps)) {
      this.propsChanged(this.props, previousProps)
    }
  }

  /**
   * Rebuilds the element from its current values and its caller's arguments,
   * writes the attributes that differ, and renders the template inside it.
   *
   * @throws {ArgumentError} when the current values or arguments are refused
   */
  #update () {
    this.#generateIdWhenMissing()
    const renderArguments = new ComponentRenderArguments(this.#component, this.#currentArguments())
    this.#writeAttributes(Component.#htmlTagFor(this.#component, renderArguments).domAttributes)
    render(this.template(), this.element)
    this.#rendered = true
  }

  /**
   * The caller's arguments, with the element's tag and id and the current
   * value of every value and variant.
   *
   * @returns {import('./render_arguments.js').PassedRenderArguments}
   */
  #currentArguments () {
    const { values, variants } = this.#component.definition
    const current = declarations => Object.fromEntries(declarations.map(({ name }) => [name, this[`${name}Value`]]))
    return {
      ...this.#passed,
      tag: this.element.localName,
      id: this.element.id,
      ...current(variants),
      values: current(values)
    }
  }

  /**
   * Writes each attribute whose value differs from the element's, and removes
   * the ones now left out: the parent's re-render may have written its own
   * view of them since.
   *
   * @param {Record<string, string | null>} attributes
   */
  #writeAttributes (attributes) {
    const names = new Set([...Object.keys(this.#previousAttributes), ...Object.keys(attributes)])
    names.forEach(name => {
      const value = attributes[name] ?? null
      if (value === null) this.element.removeAttribute(name)
      else if (this.element.getAttribute(name) !== value) this.element.setAttribute(name, value)
    })
    this.#previousAttributes = attributes
  }
}

/**
 * @param {Record<string, unknown>} props
 * @param {Record<string, unknown>} previous
 * @returns {boolean} whether a prop was added, removed or replaced by another object
 */
function propsDiffer (props, previous) {
  const names = new Set([...Object.keys(props), ...Object.keys(previous)])
  return [...names].some(name => !Object.is(props[name], previous[name]))
}
