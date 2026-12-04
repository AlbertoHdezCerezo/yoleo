import { ArgumentError, AttributeError, describe } from '../errors.js'
import { HtmlTag } from '../html/html_tag.js'
import { FRAMEWORK_DATA } from './definition.js'
import { slotsFor } from './slots.js'
import { ComponentStimulusAttributes } from './stimulus_attributes.js'

/**
 * A parent's method, named for a child's `actions` with
 * `this.boundMethodToChildComponent(name)`.
 *
 * @typedef {object} BoundMethod
 * @property {string} identifier the identifier of the component the method belongs to
 * @property {string} method
 */

/**
 * What a caller passes to a component's `render()`. Any declared variant is
 * also an argument of its own name (`variant: 'primary'`, `busy: true`).
 *
 * @typedef {object} PassedRenderArguments
 * @property {string} [tag] the element, when not the declared default; one of the allowed tags
 * @property {string} [id]
 * @property {Record<string, unknown>} [values] declared values, by name
 * @property {Record<string, unknown>} [props] declared props, by name
 * @property {import('../html/class_list.js').ClassInput} [classes] added, or switched off with `false`
 * @property {Record<string, unknown>} [attributes]
 * @property {Record<string, unknown>} [aria]
 * @property {Record<string, unknown>} [data] any key the framework does not write
 * @property {Record<string, unknown>} [slots] declared slots, by name
 * @property {Record<string, BoundMethod | BoundMethod[]>} [actions] declared actions → the parent's methods they run
 */

/**
 * The arguments a caller passes to a component's `render()`, validated against
 * the component's definition. Besides the caller's arguments, it reads every
 * value, variant and prop by name, with the defaults filled in, and every
 * slot, typed ones rendered as their component. It is what the functions of a
 * definition receive (`({ busy, tag }) => …`), and the `this` of the
 * component's template, which also builds with its tools (`this.htmlTag()`).
 *
 * @example
 * const renderArguments = new ComponentRenderArguments(Button, { busy: true, slots: { default: 'Download' } })
 * renderArguments.tag  // 'button'
 * renderArguments.busy // true
 * renderArguments.size // 'medium', the default
 */
export class ComponentRenderArguments {
  /** @type {string} */
  #identifier
  /** @type {import('./definition.js').ComponentDefinition} */
  #definition
  /** @type {string} */
  #tag
  /** @type {string | undefined} */
  #id
  /** @type {Record<string, unknown>} */
  #variants
  /** @type {Record<string, unknown>} */
  #values
  /** @type {Record<string, unknown>} */
  #props
  /** @type {import('../html/class_list.js').ClassInput} */
  #classes
  /** @type {Record<string, unknown> | undefined} */
  #attributes
  /** @type {Record<string, unknown> | undefined} */
  #aria
  /** @type {Record<string, unknown>} */
  #data
  /** @type {Record<string, unknown>} the slots the caller passed, as passed */
  #slotsArguments
  /** @type {Record<string, unknown>} what the template reads as `this.slots` */
  #slots
  /** @type {Record<string, BoundMethod | BoundMethod[]>} */
  #actions

  /**
   * @param {{ identifier: string, definition: import('./definition.js').ComponentDefinition }} component the component class
   * @param {PassedRenderArguments} [passed]
   * @throws {ArgumentError} when the caller passes something the definition does not declare, or a value it
   *   refuses, including a typed slot's options its component refuses
   */
  constructor ({ identifier, definition }, passed = {}) {
    const { tag, id, values = {}, props = {}, classes, attributes, aria, data = {}, slots = {}, actions = {}, ...variants } = passed
    this.#identifier = identifier
    this.#definition = definition
    this.#tag = tag ?? definition.tag.name
    this.#id = id
    this.#variants = variants
    this.#values = values
    this.#props = props
    this.#classes = classes
    this.#attributes = attributes
    this.#aria = aria
    this.#data = data
    this.#slotsArguments = slots
    this.#actions = actions

    this.#tagMustBeOneOfTheAllowedTags()
    this.#variantsMustBeDeclared()
    this.#valuesMustBeDeclared()
    this.#propsMustBeDeclared()
    this.#slotsMustBeDeclared()
    this.#actionsMustBeDeclared()
    this.#valuesAndVariantsMustBeOfTheirType()
    this.#valuesAndVariantsMustBeOneOfTheirAllowedValues()
    this.#requiredSlotsMustBeFilled()
    this.#dataCannotOverwriteWhatTheFrameworkWrites()

    // Rendering the typed slots validates their options against their components.
    this.#slots = slotsFor(definition, slots)

    // Read by name by the definition's functions; the definition reserves the
    // names of this class's getters, so they never collide.
    const byName = [
      ...definition.valueDeclarations.map(({ name, default: defaultValue }) => [name, this.#passedValue(name) ?? defaultValue]),
      ...Object.entries(props)
    ]
    Object.defineProperties(this, Object.fromEntries(byName.map(([name, value]) => [name, { value, enumerable: true }])))
  }

  /** @returns {string} the tag to render: the caller's, or the declared default */
  get tag () {
    return this.#tag
  }

  /** @returns {string | undefined} */
  get id () {
    return this.#id
  }

  /** @returns {Record<string, unknown>} the values the caller passed, without the variants */
  get values () {
    return this.#values
  }

  /** @returns {Record<string, unknown>} */
  get props () {
    return this.#props
  }

  /** @returns {import('../html/class_list.js').ClassInput} */
  get classes () {
    return this.#classes
  }

  /** @returns {Record<string, unknown> | undefined} */
  get attributes () {
    return this.#attributes
  }

  /** @returns {Record<string, unknown> | undefined} */
  get aria () {
    return this.#aria
  }

  /** @returns {Record<string, unknown>} */
  get data () {
    return this.#data
  }

  /**
   * Every declared slot by name, so a template never has to check whether
   * one exists: `undefined` for an unfilled `rendersOne` and `[]` for an
   * unfilled `rendersMany`. A slot typed to a component comes rendered as
   * that component, and renders again with extra options (see slots.js).
   *
   * @returns {Record<string, unknown>}
   */
  get slots () {
    return this.#slots
  }

  /** @returns {Record<string, BoundMethod | BoundMethod[]>} */
  get actions () {
    return this.#actions
  }

  /**
   * An element to place inside the component's template. Its errors name the
   * component.
   *
   * @example
   * this.htmlTag('p', { id: `${this.id}-hint`, classes: 'tw:text-xs' }).render(this.slots.hint)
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
      throw new ArgumentError({ message: `${this.#identifier}: ${error.message}`, component: this.#identifier, cause: error })
    }
  }

  /**
   * Single Stimulus attributes for the elements of the component's template:
   * `this.stimulus.target(name)`, `.action(event, method)`, `.param(name, value)`.
   *
   * @returns {ComponentStimulusAttributes}
   */
  get stimulus () {
    return new ComponentStimulusAttributes(this.#identifier, this.#definition)
  }

  /**
   * Names one of the component's methods for a child's `actions`, in its
   * template: `Button.render({ actions: { press: this.boundMethodToChildComponent('start') } })`.
   *
   * @param {string} name
   * @returns {BoundMethod}
   * @throws {ArgumentError} when the component has no method of that name
   */
  boundMethodToChildComponent (name) {
    if (!this.#definition.definesMethod(name)) this.#fail(`has no method "${name}"`)
    return { identifier: this.#identifier, method: name }
  }

  #tagMustBeOneOfTheAllowedTags () {
    const { allowed } = this.#definition.tag
    if (allowed && !allowed.includes(this.#tag)) {
      this.#fail(`tag "${this.#tag}" is not allowed. Allowed tags: ${allowed.join(', ')}`)
    }
  }

  #variantsMustBeDeclared () {
    this.#namesMustBeDeclared('variant', this.#variants, this.#definition.variants.map(variant => variant.name))
  }

  #valuesMustBeDeclared () {
    this.#namesMustBeDeclared('value', this.#values, this.#definition.values.map(value => value.name))
  }

  #propsMustBeDeclared () {
    this.#namesMustBeDeclared('prop', this.#props, this.#definition.props)
  }

  #slotsMustBeDeclared () {
    this.#namesMustBeDeclared('slot', this.#slotsArguments, this.#definition.slots.map(slot => slot.name))
  }

  #actionsMustBeDeclared () {
    this.#namesMustBeDeclared('action', this.#actions, Object.keys(this.#definition.actions))
  }

  #valuesAndVariantsMustBeOfTheirType () {
    this.#passedValueDeclarations()
      .filter(({ name, type }) => !type.isOfType(this.#passedValue(name)))
      .forEach(({ name }) => this.#fail(`"${name}" does not accept ${describe(this.#passedValue(name))}`))
  }

  #valuesAndVariantsMustBeOneOfTheirAllowedValues () {
    this.#passedValueDeclarations()
      .filter(({ name, allowed }) => allowed && !allowed.includes(this.#passedValue(name)))
      .forEach(({ name, allowed }) => this.#fail(`"${name}" must be one of ${allowed.join(', ')} (got ${describe(this.#passedValue(name))})`))
  }

  #requiredSlotsMustBeFilled () {
    this.#definition.slots
      .filter(({ required, name, many }) => required && !(many ? this.#slotsArguments[name]?.length > 0 : this.#slotsArguments[name] != null))
      .forEach(({ name }) => this.#fail(`slot "${name}" is required`))
  }

  // Besides component, controller and action, the framework writes each
  // variant's data attribute and the Stimulus attributes named after the identifier.
  #dataCannotOverwriteWhatTheFrameworkWrites () {
    const variantNames = this.#definition.variants.map(variant => variant.name)
    Object.keys(this.#data)
      .filter(key => FRAMEWORK_DATA.includes(key) || variantNames.includes(key) || key.startsWith(this.#identifier))
      .forEach(key => this.#fail(`data "${key}" is written by the framework and cannot be passed`))
  }

  #namesMustBeDeclared (kind, passed, declared) {
    Object.keys(passed)
      .filter(name => !declared.includes(name))
      .forEach(name => this.#fail(`unknown ${kind} "${name}" passed to render(). Declared: ${declared.join(', ') || 'none'}`))
  }

  /** @returns {import('./definition.js').ValueDeclaration[]} the values and variants the caller passed */
  #passedValueDeclarations () {
    return this.#definition.valueDeclarations.filter(({ name }) => this.#passedValue(name) !== undefined)
  }

  /** @returns {unknown} the value or variant the caller passed, or undefined */
  #passedValue (name) {
    return Object.hasOwn(this.#values, name) ? this.#values[name] : this.#variants[name]
  }

  #fail (message) {
    throw new ArgumentError({ message: `${this.#identifier}: ${message}`, component: this.#identifier })
  }
}
