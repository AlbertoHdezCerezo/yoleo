import { ArgumentError, describe } from '../errors.js'
import { FRAMEWORK_DATA } from './definition.js'
import { ComponentTemplateTools } from './mixins/component_template_tools.js'
import { slotsFor } from './slots.js'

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
 * component's template, which also builds with the ComponentTemplateTools
 * mixin (`this.htmlTag()`, `this.stimulus`).
 *
 * @example
 * const renderArguments = new ComponentRenderArguments(Button, { busy: true, slots: { default: 'Download' } })
 * renderArguments.tag  // 'button'
 * renderArguments.busy // true
 * renderArguments.size // 'medium', the default
 */
export class ComponentRenderArguments {
  static {
    Object.defineProperties(this.prototype, Object.getOwnPropertyDescriptors(ComponentTemplateTools))
  }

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
  /** @type {PassedRenderArguments} what the caller passed, as passed */
  #passed

  /**
   * @param {{ identifier: string, definition: import('./definition.js').ComponentDefinition }} component the component class
   * @param {PassedRenderArguments} [passed]
   * @param {ComponentRenderArguments} [validated] render arguments already built from the same arguments but
   *   the id (see `withId`): their validations of the caller's arguments and their slots are reused
   * @throws {ArgumentError} when the caller passes something the definition does not declare, or a value it
   *   refuses, including a typed slot's options its component refuses
   */
  constructor ({ identifier, definition }, passed = {}, validated = undefined) {
    const { tag, id, values = {}, props = {}, classes, attributes, aria, data = {}, slots = {}, actions = {}, ...variants } = passed
    this.#passed = passed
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

    if (validated) {
      this.#slots = validated.#slots
    } else {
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
    }

    // Read by name by the definition's functions; the definition reserves the
    // names of this class's getters, so they never collide.
    const byName = [
      ...definition.valueDeclarations.map(({ name, default: defaultValue }) => [name, this.#passedValue(name) ?? defaultValue]),
      ...Object.entries(props)
    ]
    Object.defineProperties(this, Object.fromEntries(byName.map(([name, value]) => [name, { value, enumerable: true }])))

    // The component's own rules read the values, props and slots by name.
    this.#componentValidationsMustPass()
  }

  /** @returns {string} the component's identifier */
  get identifier () {
    return this.#identifier
  }

  /** @returns {import('./definition.js').ComponentDefinition} the component's definition */
  get definition () {
    return this.#definition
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
   * The same arguments with another id, without validating the caller's
   * arguments or rendering the typed slots again: the component's directive
   * uses it to give the element its generated id. The component's own
   * validations run again, since a rule can read the id.
   *
   * @param {string} id
   * @returns {ComponentRenderArguments}
   * @throws {ArgumentError} when the id breaks one of the component's own rules
   */
  withId (id) {
    return new ComponentRenderArguments({ identifier: this.#identifier, definition: this.#definition }, { ...this.#passed, id }, this)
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

  #componentValidationsMustPass () {
    this.#definition.failedValidations(this).forEach(name => this.#fail(humanize(name)))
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

/**
 * @param {string} name a camelCase validation name, `linkMustHaveAnHref`
 * @returns {string} the rule as words, `link must have an href`
 */
function humanize (name) {
  return name.replace(/[A-Z]/g, letter => ` ${letter.toLowerCase()}`)
}
