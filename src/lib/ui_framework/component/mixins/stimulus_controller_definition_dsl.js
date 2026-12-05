import { ComponentDefinition } from '../definition.js'
import { VariantDefinition } from '../variant_definition.js'

/** @type {WeakMap<Function, ComponentDefinition>} */
const definitions = new WeakMap()

/**
 * The DSL, as a mixin of static members for a Stimulus controller class: the
 * declarations a component makes in its `static {}` block, each written into
 * the class's definition (`this.definition`). A class's definition starts as
 * a copy of its parent's, so a subclass adds to it without changing the
 * parent. Stimulus reads the class's values and targets from the definition.
 * Reading the rest of the definition is the component's job (see BaseComponent).
 *
 * Attach it to a class with `Object.defineProperties(Class,
 * Object.getOwnPropertyDescriptors(StimulusControllerDefinitionDsl))`, which
 * keeps its getters as getters.
 *
 * @example
 * class Button extends BaseComponent {
 *   static {
 *     this.defaultTag('button', { allowed: ['button', 'a'] })
 *     this.variants('size', { small: 'tw:h-7', medium: 'tw:h-9' }, { default: 'medium' })
 *     this.attribute({ type: ({ tag }) => (tag === 'button' ? 'button' : null) })
 *     this.actions({ press: 'click' })
 *   }
 *
 *   press () {}
 * }
 */
export const StimulusControllerDefinitionDsl = {
  /** @returns {ComponentDefinition} what this class declares, its parent's declarations included */
  get definition () {
    if (!definitions.has(this)) {
      // the first class with the mixin starts empty; its subclasses from their parent's
      const inherited = Object.getPrototypeOf(this).definition
      definitions.set(this, inherited ? inherited.copy(this) : new ComponentDefinition(this))
    }
    return definitions.get(this)
  },

  /**
   * The Stimulus identifier, `yo-<namespace>--<name>`, which the registry
   * sets from the file path. Kept in the class's own definition, so a
   * subclass never answers with its parent's.
   *
   * @returns {string}
   * @throws {import('../../errors.js').DeclarationError} when the class is not registered yet
   */
  get identifier () {
    return this.definition.identifier
  },

  /** @param {string} identifier */
  set identifier (identifier) {
    this.definition.identifier = identifier
  },

  /** @returns {Record<string, { type: Function, default: unknown }>} the values and variants, which Stimulus reads when the class is registered */
  get values () {
    return this.definition.stimulusValues
  },

  /** @returns {string[]} the targets, which Stimulus reads when the class is registered */
  get targets () {
    return this.definition.targets
  },

  /**
   * The element the component renders as when the caller passes no `tag`
   * (without a declaration: `div`). With `allowed`, a caller's `tag` must be
   * one of them, and so must the default.
   *
   * @param {string} name
   * @param {{ allowed?: string[] }} [options]
   */
  defaultTag (name, { allowed } = {}) {
    this.definition.declareTag(name, allowed)
  },

  /**
   * A Stimulus value, written into the DOM and read as `this.<name>Value`.
   *
   * @param {string} name camelCase
   * @param {import('../../attributes/definitions/stimulus/value_definitions.js').StimulusValueType} type one of StimulusValueTypes
   * @param {{ default?: unknown, in?: unknown[] }} [options] the starting value (the type's empty value
   *   otherwise), and the only values accepted
   */
  value (name, type, options) {
    this.definition.declareValue(name, type, options)
  },

  /**
   * Data handed from the parent as a JS property, never written into the DOM.
   *
   * @param {string} name
   */
  prop (name) {
    this.definition.declareProp(name)
  },

  /**
   * A named choice that changes the look: a value of that name limited to the
   * keys, the chosen key's classes, and `data-<name>="<key>"` on the element.
   * A yes/no variant has the keys `false` and `true`, and takes a boolean.
   *
   * @param {string} name
   * @param {Record<string, string>} classesByKey
   * @param {{ default: string | boolean }} options
   */
  variants (name, classesByKey, options) {
    this.definition.declareVariant(new VariantDefinition(name, classesByKey, options))
  },

  /**
   * Classes on the component's element. Every option that changes the look
   * is a variant, not a class added here.
   *
   * @param {string} classes
   */
  classes (classes) {
    this.definition.declareClasses(classes)
  },

  /**
   * HTML attributes on the element. A function receives the render
   * arguments, which read every value, variant and prop by name, and `tag`.
   * Calling it again adds keys or replaces them.
   *
   * @param {Record<string, unknown>} attributes
   */
  attribute (attributes) {
    this.definition.declareAttributes(attributes)
  },

  /**
   * ARIA attributes on the element, keyed without `aria-`. A function receives
   * the render arguments, as in `attribute()`. Calling it again adds keys or
   * replaces them.
   *
   * @param {Record<string, unknown>} aria
   */
  aria (aria) {
    this.definition.declareAria(aria)
  },

  /**
   * `data-*` attributes on the element, with camelCase keys. A function
   * receives the render arguments, as in `attribute()`. Calling it again adds
   * keys or replaces them.
   *
   * @param {Record<string, unknown>} data
   */
  data (data) {
    this.definition.declareData(data)
  },

  /**
   * An element inside the template, reached as `this.<name>Target`.
   *
   * @param {string} name camelCase
   */
  target (name) {
    this.definition.declareTarget(name)
  },

  /**
   * A slot for one part; `default` is the main content. A slot
   * `completedInTemplate`, typed to a component, takes part of that
   * component's options: the template adds the rest with `.render(extra)`
   * (see slots.js), and `render()` runs the template once to validate them.
   *
   * @param {string} name
   * @param {{ required?: boolean, component?: Function, completedInTemplate?: boolean }} [options]
   */
  rendersOne (name, { required = false, component, completedInTemplate = false } = {}) {
    this.definition.declareSlot({ name, many: false, required, component, completedInTemplate })
  },

  /**
   * A slot for a repeated part; with `required`, at least one.
   *
   * @param {string} name
   * @param {{ required?: boolean, component?: Function }} [options]
   */
  rendersMany (name, { required = false, component } = {}) {
    this.definition.declareSlot({ name, many: true, required, component })
  },

  /**
   * The actions a caller may hook into, each triggered by one or more events.
   * Each action is a method of the component with the same name, which runs
   * before the caller's methods. Calling it again adds actions or replaces
   * their events.
   *
   * @param {Record<string, string | string[]>} actions action name → event or events
   */
  actions (actions) {
    this.definition.declareActions(actions)
  },

  /**
   * Rules of the component's own about its render arguments, beyond what each
   * declaration says, each a static method of that name. It receives the
   * render arguments (as the functions in `attribute()` do) and returns false
   * when they break the rule. The rules run whenever the component renders;
   * a broken one raises an ArgumentError naming the component and the rule.
   * Calling it again adds rules.
   *
   * @example
   * static { this.validates('linkMustHaveAnHref') }
   * static linkMustHaveAnHref ({ tag, attributes }) { return tag !== 'a' || Boolean(attributes?.href) }
   *
   * @param {...string} names
   */
  validates (...names) {
    this.definition.declareValidations(names)
  }
}
