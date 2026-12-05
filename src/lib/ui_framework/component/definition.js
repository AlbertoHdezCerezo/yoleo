import * as Attributes from '../attributes/index.js'
import { AttributeError, DeclarationError, describe } from '../errors.js'
import { HtmlTag } from '../html/html_tag.js'

const { ValueTypes } = Attributes.Stimulus

// Stimulus reads a value's type from the native constructor, and starts an
// undeclared default from that type's empty value.
const NATIVE_TYPES = new Map([
  [ValueTypes.String, String],
  [ValueTypes.Number, Number],
  [ValueTypes.Boolean, Boolean],
  [ValueTypes.Array, Array],
  [ValueTypes.Object, Object]
])
const EMPTY_VALUES = new Map([
  [ValueTypes.String, () => ''],
  [ValueTypes.Number, () => 0],
  [ValueTypes.Boolean, () => false],
  [ValueTypes.Array, () => []],
  [ValueTypes.Object, () => ({})]
])

const DEFAULT_TAG = 'div'

/** The prefix of every component's identifier, `yo-<namespace>--<name>`; `data-component` leaves it out. */
export const IDENTIFIER_PREFIX = 'yo-'

/**
 * The data attributes the framework writes from a component's identifier and
 * actions; neither a declaration nor a caller can replace them.
 */
export const FRAMEWORK_DATA = ['component', 'controller', 'action']

// The arguments render() takes, which ComponentRenderArguments reads under
// these names, and its other members: the component it renders, the tools a
// template builds with, and withId. No value, variant or prop can use them,
// since templates and declaration functions read those by name on the same
// object.
const RENDER_ARGUMENTS = ['tag', 'id', 'values', 'props', 'classes', 'attributes', 'aria', 'data', 'slots', 'actions']
const RENDER_ARGUMENTS_MEMBERS = ['identifier', 'definition', 'htmlTag', 'stimulus', 'boundMethodToChildComponent', 'withId']

/**
 * A value or a variant: a variant is a value limited to its keys.
 *
 * @typedef {object} ValueDeclaration
 * @property {string} name
 * @property {import('../attributes/definitions/stimulus/value_definitions.js').StimulusValueType} type
 * @property {unknown} default
 * @property {unknown[]} [allowed] the only values accepted, when given
 */

/**
 * @typedef {object} SlotDeclaration
 * @property {string} name
 * @property {boolean} many a repeated part (`rendersMany`) rather than one (`rendersOne`)
 * @property {boolean} required
 * @property {Function} [component] the component the slot is typed to
 * @property {boolean} [completedInTemplate] its options are completed by the template, so they are validated whole only then
 */

/**
 * Everything a component declares in its static block: its tag, values,
 * variants, props, classes, attributes, ARIA, data, targets, slots, actions
 * and validations. The DSL (StimulusControllerDefinitionDsl) writes it; the component
 * reads it to render itself. `validate()` enforces the rules a definition must
 * follow.
 *
 * The functions declared for attributes, ARIA and data receive the
 * component's render arguments (ComponentRenderArguments), which read every
 * value, variant and prop by name, and the rendered `tag`.
 *
 * @example
 * const definition = new ComponentDefinition(Button)
 * definition.declareTag('button', ['button', 'a'])
 * definition.declareAttributes({ type: ({ tag }) => (tag === 'button' ? 'button' : null) })
 * definition.attributesFor({ tag: 'a' }) // { type: null }
 */
export class ComponentDefinition {
  /** @type {{ name: string, prototype: object }} the component class this definition belongs to */
  #component
  /** @type {string | undefined} set when the component is registered; never copied to a subclass */
  #identifier
  /** @type {{ name: string, allowed?: string[] }} */
  #tag = { name: DEFAULT_TAG }
  /** @type {ValueDeclaration[]} */
  #values = []
  /** @type {import('./variant_definition.js').VariantDefinition[]} */
  #variants = []
  /** @type {string[]} */
  #props = []
  /** @type {string[]} */
  #classes = []
  /** @type {Record<string, unknown>} */
  #attributes = {}
  /** @type {Record<string, unknown>} */
  #aria = {}
  /** @type {Record<string, unknown>} */
  #data = {}
  /** @type {string[]} */
  #targets = []
  /** @type {SlotDeclaration[]} */
  #slots = []
  /** @type {Record<string, string[]>} action name → the events that trigger it */
  #actions = {}
  /** @type {string[]} the names of the component's static methods that validate its render arguments */
  #validations = []

  /**
   * @param {{ name: string, prototype: object }} component the component class this definition belongs to
   */
  constructor (component) {
    this.#component = component
  }

  /**
   * @param {{ name: string, prototype: object }} component the subclass the copy belongs to
   * @returns {ComponentDefinition} a copy to add to without changing this one; it has no
   *   identifier until the subclass is registered
   */
  copy (component) {
    const copy = new ComponentDefinition(component)
    copy.#tag = { ...this.#tag }
    copy.#values = [...this.#values]
    copy.#variants = [...this.#variants]
    copy.#props = [...this.#props]
    copy.#classes = [...this.#classes]
    copy.#attributes = { ...this.#attributes }
    copy.#aria = { ...this.#aria }
    copy.#data = { ...this.#data }
    copy.#targets = [...this.#targets]
    copy.#slots = [...this.#slots]
    copy.#actions = { ...this.#actions }
    copy.#validations = [...this.#validations]
    return copy
  }

  /**
   * The component's Stimulus identifier, `yo-<namespace>--<name>`, which the
   * registry sets from the file path. Each class has its own: a subclass does
   * not inherit its parent's, so it can never render as its parent.
   *
   * @returns {string}
   * @throws {DeclarationError} when the component is not registered yet
   */
  get identifier () {
    if (this.#identifier === undefined) {
      throw new DeclarationError({
        message: `${this.#component.name} is not registered: its identifier is set when it is registered`,
        component: this.#component.name
      })
    }
    return this.#identifier
  }

  /** @param {string} identifier */
  set identifier (identifier) {
    this.#identifier = identifier
  }

  /**
   * @param {string} name
   * @param {string[]} [allowed]
   */
  declareTag (name, allowed) {
    this.#tag = { name, allowed }
  }

  /**
   * @param {string} name
   * @param {ValueDeclaration['type']} type
   * @param {{ default?: unknown, in?: unknown[] }} [options] without `default`, the type's empty value
   */
  declareValue (name, type, { default: defaultValue = EMPTY_VALUES.get(type)(), in: allowed } = {}) {
    this.#values.push({ name, type, default: defaultValue, allowed })
  }

  /** @param {import('./variant_definition.js').VariantDefinition} variant */
  declareVariant (variant) {
    this.#variants.push(variant)
  }

  /** @param {string} name */
  declareProp (name) {
    this.#props.push(name)
  }

  /** @param {string} classes */
  declareClasses (classes) {
    this.#classes.push(classes)
  }

  /** @param {Record<string, unknown>} attributes added to, or replacing, the declared ones */
  declareAttributes (attributes) {
    this.#attributes = { ...this.#attributes, ...attributes }
  }

  /** @param {Record<string, unknown>} aria added to, or replacing, the declared ones */
  declareAria (aria) {
    this.#aria = { ...this.#aria, ...aria }
  }

  /** @param {Record<string, unknown>} data added to, or replacing, the declared ones */
  declareData (data) {
    this.#data = { ...this.#data, ...data }
  }

  /** @param {string} name */
  declareTarget (name) {
    this.#targets.push(name)
  }

  /** @param {SlotDeclaration} slot */
  declareSlot (slot) {
    this.#slots.push(slot)
  }

  /** @param {Record<string, string | string[]>} actions added to, or replacing, the declared ones */
  declareActions (actions) {
    const events = Object.entries(actions).map(([name, event]) => [name, [event].flat()])
    this.#actions = { ...this.#actions, ...Object.fromEntries(events) }
  }

  /** @param {string[]} names static methods of the component, each validating one rule of its render arguments */
  declareValidations (names) {
    this.#validations.push(...names)
  }

  /** @returns {{ name: string, allowed?: string[] }} the default tag, and the tags a caller may pick */
  get tag () {
    return this.#tag
  }

  /** @returns {ValueDeclaration[]} the values, without the variants */
  get values () {
    return this.#values
  }

  /** @returns {import('./variant_definition.js').VariantDefinition[]} */
  get variants () {
    return this.#variants
  }

  /** @returns {ValueDeclaration[]} the values, then the variants as values */
  get valueDeclarations () {
    return [
      ...this.#values,
      ...this.#variants.map(variant => ({ name: variant.name, type: variant.type, default: variant.default, allowed: variant.allowed }))
    ]
  }

  /** @returns {string[]} */
  get props () {
    return this.#props
  }

  /** @returns {string[]} */
  get targets () {
    return this.#targets
  }

  /** @returns {SlotDeclaration[]} */
  get slots () {
    return this.#slots
  }

  /** @returns {Record<string, string[]>} action name → the events that trigger it */
  get actions () {
    return this.#actions
  }

  /**
   * @param {import('./render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {string[]} the component's validations whose static method returns false for these arguments, in declared order
   */
  failedValidations (renderArguments) {
    return this.#validations.filter(name => !this.#component[name](renderArguments))
  }

  /** @returns {Record<string, { type: Function, default: unknown }>} the values and variants, as Stimulus's `static values` */
  get stimulusValues () {
    return Object.fromEntries(this.valueDeclarations
      .map(value => [value.name, { type: NATIVE_TYPES.get(value.type), default: value.default }]))
  }

  /**
   * @param {import('./render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {string[]} the base classes, then the chosen variants' classes
   */
  classesFor (renderArguments) {
    return [...this.#classes, ...this.#variants.map(variant => variant.classesFor(renderArguments[variant.name]))]
  }

  /**
   * @param {import('./render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {Record<string, unknown>} the declared attributes, functions called on the render arguments
   */
  attributesFor (renderArguments) {
    return resolve(this.#attributes, renderArguments)
  }

  /**
   * @param {import('./render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {Record<string, unknown>} the declared ARIA attributes, functions called on the render arguments
   */
  ariaFor (renderArguments) {
    return resolve(this.#aria, renderArguments)
  }

  /**
   * @param {import('./render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {Record<string, unknown>} the declared data attributes, functions called on the
   *   render arguments, then each variant's `data-<name>` with its chosen key
   */
  dataFor (renderArguments) {
    return {
      ...resolve(this.#data, renderArguments),
      ...Object.fromEntries(this.#variants.map(variant => [variant.name, String(renderArguments[variant.name])]))
    }
  }

  /**
   * @param {string} name
   * @returns {boolean} whether the component defines an instance method of that name, not one of the framework's
   */
  definesMethod (name) {
    return !(name in frameworkClassOf(this.#component).prototype) &&
      typeof propertyDescriptorOf(this.#component.prototype, name)?.value === 'function'
  }

  /**
   * Validates the definition against the rules a definition must follow.
   * Called when the component is registered, once its identifier is set.
   *
   * @throws {DeclarationError} naming the component and what is wrong, or when it is not registered yet
   */
  validate () {
    this.#defaultTagMustBeOneOfTheAllowedTags()
    this.#valueVariantAndPropNamesMustBeUnique()
    this.#targetNamesMustBeUnique()
    this.#slotNamesMustBeUnique()
    this.#slotsCompletedInTemplateMustBeTyped()
    this.#valueVariantAndPropNamesCannotBeRenderArguments()
    this.#valueVariantAndPropNamesCannotBeRenderArgumentsMembers()
    this.#dataCannotOverwriteWhatTheFrameworkWrites()
    this.#defaultsMustBeOneOfTheAllowedValues()
    this.#actionsCannotBeFrameworkMembers()
    this.#actionsMustBeMethodsOfTheComponent()
    this.#validationsCannotBeFrameworkMembers()
    this.#validationsMustBeStaticMethodsOfTheComponent()
    this.#namesAndValuesMustFollowTheirAttributeRules()
  }

  #defaultTagMustBeOneOfTheAllowedTags () {
    const { name, allowed } = this.#tag
    if (allowed && !allowed.includes(name)) {
      this.#fail(`default tag "${name}" is not one of its allowed tags (${allowed.join(', ')})`)
    }
  }

  // Values, variants and props are read by name from the same render arguments.
  #valueVariantAndPropNamesMustBeUnique () {
    this.#namesMustBeUnique('value, variant or prop', this.#valueVariantAndPropNames)
  }

  #targetNamesMustBeUnique () {
    this.#namesMustBeUnique('target', this.#targets)
  }

  #slotNamesMustBeUnique () {
    this.#namesMustBeUnique('slot', this.#slots.map(slot => slot.name))
  }

  // only a component's options can be completed
  #slotsCompletedInTemplateMustBeTyped () {
    this.#slots
      .filter(({ completedInTemplate, component }) => completedInTemplate && !component)
      .forEach(({ name }) => this.#fail(`slot "${name}" is completed in the template but not typed to a component`))
  }

  #valueVariantAndPropNamesCannotBeRenderArguments () {
    this.#valueVariantAndPropNames
      .filter(name => RENDER_ARGUMENTS.includes(name))
      .forEach(name => this.#fail(`"${name}" is reserved: render() takes an argument of that name`))
  }

  #valueVariantAndPropNamesCannotBeRenderArgumentsMembers () {
    this.#valueVariantAndPropNames
      .filter(name => RENDER_ARGUMENTS_MEMBERS.includes(name))
      .forEach(name => this.#fail(`"${name}" is reserved: the render arguments have a member of that name`))
  }

  // The framework writes data-component, data-controller and data-action, and
  // each variant writes its own data attribute.
  #dataCannotOverwriteWhatTheFrameworkWrites () {
    const variantNames = this.#variants.map(variant => variant.name)
    const reserved = [
      ...variantNames.filter(name => FRAMEWORK_DATA.includes(name)),
      ...Object.keys(this.#data).filter(key => FRAMEWORK_DATA.includes(key) || variantNames.includes(key))
    ]
    reserved.forEach(name => this.#fail(`"${name}" is reserved: the framework writes data-${name}`))
  }

  #defaultsMustBeOneOfTheAllowedValues () {
    this.valueDeclarations
      .filter(({ default: defaultValue, allowed }) => allowed && !allowed.includes(defaultValue))
      .forEach(({ name, default: defaultValue, allowed }) => this.#fail(`"${name}" default ${describe(defaultValue)} is not one of ${allowed.join(', ')}`))
  }

  #actionsCannotBeFrameworkMembers () {
    const framework = frameworkClassOf(this.#component).prototype
    Object.keys(this.#actions)
      .filter(name => name in framework)
      .forEach(name => this.#fail(`"${name}" is reserved: the framework defines it`))
  }

  #actionsMustBeMethodsOfTheComponent () {
    Object.keys(this.#actions)
      .filter(name => typeof propertyDescriptorOf(this.#component.prototype, name)?.value !== 'function')
      .forEach(name => this.#fail(`action "${name}" has no method of that name`))
  }

  #validationsCannotBeFrameworkMembers () {
    const framework = frameworkClassOf(this.#component)
    this.#validations
      .filter(name => name in framework)
      .forEach(name => this.#fail(`validation "${name}" is reserved: the framework defines it`))
  }

  #validationsMustBeStaticMethodsOfTheComponent () {
    this.#validations
      .filter(name => typeof propertyDescriptorOf(this.#component, name)?.value !== 'function')
      .forEach(name => this.#fail(`validation "${name}" has no static method of that name`))
  }

  // Builds every attribute the definition writes, so the attribute classes
  // validate each name and value.
  #namesAndValuesMustFollowTheirAttributeRules () {
    const { identifier } = this
    try {
      return [
        new Attributes.Stimulus.Controller(identifier),
        ...[this.#tag.name, ...(this.#tag.allowed ?? [])].map(tag => new HtmlTag({ tag })),
        ...this.valueDeclarations.map(({ name, type, default: defaultValue }) => new Attributes.Stimulus.Value(identifier, name, defaultValue, type)),
        ...this.#targets.map(name => new Attributes.Stimulus.Target(identifier, name)),
        ...Object.entries(this.#actions).flatMap(([name, events]) =>
          events.map(event => new Attributes.Stimulus.Action({ event, identifier, method: name }))),
        ...Object.keys(this.#attributes).map(name => new Attributes.Html(name, null)),
        ...Object.keys(this.#aria).map(key => new Attributes.Aria(key, null)),
        ...Object.keys(this.#data).map(key => new Attributes.Data(key, null))
      ]
    } catch (error) {
      // the attribute classes know the rules of each name and value, but not which component they are declared in
      if (!(error instanceof AttributeError)) throw error
      throw new DeclarationError({ message: `${identifier}: ${error.message}`, component: identifier, cause: error })
    }
  }

  #namesMustBeUnique (kind, names) {
    names
      .filter((name, index) => names.indexOf(name) !== index)
      .forEach(name => this.#fail(`${kind} "${name}" is declared twice`))
  }

  #fail (message) {
    const { identifier } = this
    throw new DeclarationError({ message: `${identifier}: ${message}`, component: identifier })
  }

  get #valueVariantAndPropNames () {
    return [...this.valueDeclarations.map(value => value.name), ...this.#props]
  }
}

/**
 * @param {Record<string, unknown>} declared
 * @param {import('./render_arguments.js').ComponentRenderArguments} renderArguments
 * @returns {Record<string, unknown>} the declared values, functions called on the render arguments
 */
function resolve (declared, renderArguments) {
  return Object.fromEntries(Object.entries(declared)
    .map(([name, value]) => [name, typeof value === 'function' ? value(renderArguments) : value]))
}

/**
 * Looks a property up the prototype chain without reading it, so a getter
 * (Stimulus's `identifier`, a component's own) is never called on a prototype.
 *
 * @param {object | null} object
 * @param {string} name
 * @returns {PropertyDescriptor | undefined}
 */
function propertyDescriptorOf (object, name) {
  if (object === null) return undefined
  return Object.getOwnPropertyDescriptor(object, name) ?? propertyDescriptorOf(Object.getPrototypeOf(object), name)
}

/**
 * The framework class a component builds on: the first class up its chain
 * whose parent has no definition, which is where the DSL is attached
 * (BaseComponent). Its members are the framework's, not the component's.
 *
 * @param {Function} component
 * @returns {Function}
 */
function frameworkClassOf (component) {
  const parent = Object.getPrototypeOf(component)
  return parent.definition ? frameworkClassOf(parent) : component
}
