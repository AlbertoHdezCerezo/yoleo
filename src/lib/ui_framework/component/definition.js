import { BaseDefinition, duplicatesIn, propertyDescriptorOf } from '../../declarations/index.js'
import * as Attributes from '../attributes/index.js'
import { ArgumentError, AttributeError, describe } from '../errors.js'
import { HtmlTag } from '../html/html_tag.js'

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
const RENDER_ARGUMENTS_MEMBERS = ['identifier', 'definition', 'htmlTag', 'stimulus', 'boundMethodToChildComponent', 't', 'withId']

/**
 * A value or a variant: a variant is a value limited to its keys.
 *
 * @typedef {object} ValueDeclaration
 * @property {string} name
 * @property {import('../attributes/definitions/stimulus/value_types/index.js').StimulusValueType} type
 * @property {unknown} default
 * @property {unknown[]} [allowed] the only values accepted, when given
 */

/**
 * Everything a component declares in its static block: its tag, values,
 * variants, props, classes, attributes, ARIA, data, targets, slots, actions
 * and validations. The DSL (ComponentDefinitionDsl) writes it; the component
 * reads it to render itself. `validate()` enforces the rules a definition must
 * follow, once.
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
export class ComponentDefinition extends BaseDefinition {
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
  /** @type {import('./slots/slot_declaration.js').SlotDeclaration[]} */
  #slotDeclarations = []
  /** @type {Record<string, string[]>} action name → the events that trigger it */
  #actions = {}
  /** @type {string[]} the names of the component's static methods that validate its render arguments */
  #validations = []
  /** @type {import('../../i18n/index.js').Translations | undefined} its sidecar translations, a parent's when it declares none */
  #translations

  /**
   * @param {Function} component the subclass the copy belongs to
   * @returns {ComponentDefinition} a copy to add to without changing this one, not validated yet; it has no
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
    copy.#slotDeclarations = [...this.#slotDeclarations]
    copy.#actions = { ...this.#actions }
    copy.#validations = [...this.#validations]
    copy.#translations = this.#translations
    return copy
  }

  /**
   * The component's Stimulus identifier, `yo-<namespace>--<name>`, which the
   * registry sets from the file path. Each class has its own: a subclass does
   * not inherit its parent's, so it can never render as its parent.
   *
   * @returns {string}
   * @throws {import('../../declarations/index.js').DeclarationError} when the component is not registered yet
   */
  get identifier () {
    if (this.#identifier === undefined) {
      this.raiseDslDeclarationErrorWith('is not registered: its identifier is set when it is registered')
    }
    return this.#identifier
  }

  /** @param {string} identifier */
  set identifier (identifier) {
    this.#identifier = identifier
  }

  /** @returns {string} the identifier, which survives minification, once registered; the class name until then */
  get ownerName () {
    return this.#identifier ?? super.ownerName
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
  declareValue (name, type, { default: defaultValue = type.emptyValue(), in: allowed } = {}) {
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

  /** @param {import('./slots/slot_declaration.js').SlotDeclaration} slotDeclaration */
  declareSlot (slotDeclaration) {
    this.#slotDeclarations.push(slotDeclaration)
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

  /** @param {import('../../i18n/index.js').Translations} translations replacing a parent's */
  declareTranslations (translations) {
    this.#translations = translations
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

  /** @returns {import('./slots/slot_declaration.js').SlotDeclaration[]} */
  get slotDeclarations () {
    return this.#slotDeclarations
  }

  /**
   * What a template reads as `this.slots`: every declared slot by name, so a
   * template never has to check whether one exists.
   *
   * @param {Record<string, unknown>} optionsPerSlotName the caller's `slots`
   * @returns {Record<string, import('./slots/slot.js').Slot | import('./slots/slot.js').Slot[]>}
   */
  instantiateComponentSlots (optionsPerSlotName) {
    return Object.fromEntries(this.#slotDeclarations
      .map(slotDeclaration => [slotDeclaration.name, slotDeclaration.instantiate(optionsPerSlotName[slotDeclaration.name])]))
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
    return this.#validations.filter(name => !this.owner[name](renderArguments))
  }

  /**
   * The key's text in its translations, in the page's language.
   *
   * @param {string} key
   * @param {Record<string, unknown>} [args]
   * @returns {string}
   * @throws {ArgumentError} when the component declares no translations
   * @throws {import('../../i18n/index.js').I18nError} when they have no text at the key, or it needs an argument not given
   */
  translate (key, args) {
    if (this.#translations === undefined) {
      throw new ArgumentError({ message: `${this.ownerName}: can't translate "${key}": it declares no translations`, component: this.ownerName, key })
    }
    return this.#translations.t(key, args)
  }

  /** @returns {Record<string, { type: Function, default: unknown }>} the values and variants, as Stimulus's `static values` */
  get stimulusValues () {
    return Object.fromEntries(this.valueDeclarations
      .map(value => [value.name, { type: value.type.nativeType, default: value.default }]))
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
    return !(name in frameworkClassOf(this.owner).prototype) &&
      typeof propertyDescriptorOf(this.owner.prototype, name)?.value === 'function'
  }

  /**
   * The rules a component's declarations must follow; checked when the
   * component is registered, once its identifier is set.
   *
   * @throws {import('../../declarations/index.js').DeclarationError} naming the component and what is wrong, or when it
   *   is not registered yet
   */
  validateDeclarations () {
    this.#defaultTagMustBeOneOfTheAllowedTags()
    this.#valueVariantAndPropNamesMustBeUnique()
    this.#targetNamesMustBeUnique()
    this.#slotNamesMustBeUnique()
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
      this.raiseDslDeclarationErrorWith(`default tag "${name}" is not one of its allowed tags (${allowed.join(', ')})`)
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
    this.#namesMustBeUnique('slot', this.#slotDeclarations.map(slotDeclaration => slotDeclaration.name))
  }

  #valueVariantAndPropNamesCannotBeRenderArguments () {
    this.#valueVariantAndPropNames
      .filter(name => RENDER_ARGUMENTS.includes(name))
      .forEach(name => this.raiseDslDeclarationErrorWith(`"${name}" is reserved: render() takes an argument of that name`))
  }

  #valueVariantAndPropNamesCannotBeRenderArgumentsMembers () {
    this.#valueVariantAndPropNames
      .filter(name => RENDER_ARGUMENTS_MEMBERS.includes(name))
      .forEach(name => this.raiseDslDeclarationErrorWith(`"${name}" is reserved: the render arguments have a member of that name`))
  }

  // The framework writes data-component, data-controller and data-action, and
  // each variant writes its own data attribute.
  #dataCannotOverwriteWhatTheFrameworkWrites () {
    const variantNames = this.#variants.map(variant => variant.name)
    const reserved = [
      ...variantNames.filter(name => FRAMEWORK_DATA.includes(name)),
      ...Object.keys(this.#data).filter(key => FRAMEWORK_DATA.includes(key) || variantNames.includes(key))
    ]
    reserved.forEach(name => this.raiseDslDeclarationErrorWith(`"${name}" is reserved: the framework writes data-${name}`))
  }

  #defaultsMustBeOneOfTheAllowedValues () {
    this.valueDeclarations
      .filter(({ default: defaultValue, allowed }) => allowed && !allowed.includes(defaultValue))
      .forEach(({ name, default: defaultValue, allowed }) => this.raiseDslDeclarationErrorWith(`"${name}" default ${describe(defaultValue)} is not one of ${allowed.join(', ')}`))
  }

  #actionsCannotBeFrameworkMembers () {
    const framework = frameworkClassOf(this.owner).prototype
    Object.keys(this.#actions)
      .filter(name => name in framework)
      .forEach(name => this.raiseDslDeclarationErrorWith(`"${name}" is reserved: the framework defines it`))
  }

  #actionsMustBeMethodsOfTheComponent () {
    Object.keys(this.#actions)
      .filter(name => typeof propertyDescriptorOf(this.owner.prototype, name)?.value !== 'function')
      .forEach(name => this.raiseDslDeclarationErrorWith(`action "${name}" has no method of that name`))
  }

  #validationsCannotBeFrameworkMembers () {
    const framework = frameworkClassOf(this.owner)
    this.#validations
      .filter(name => name in framework)
      .forEach(name => this.raiseDslDeclarationErrorWith(`validation "${name}" is reserved: the framework defines it`))
  }

  #validationsMustBeStaticMethodsOfTheComponent () {
    this.#validations
      .filter(name => typeof propertyDescriptorOf(this.owner, name)?.value !== 'function')
      .forEach(name => this.raiseDslDeclarationErrorWith(`validation "${name}" has no static method of that name`))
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
      this.raiseDslDeclarationErrorWith(error.message, { cause: error })
    }
  }

  #namesMustBeUnique (kind, names) {
    duplicatesIn(names).forEach(name => this.raiseDslDeclarationErrorWith(`${kind} "${name}" is declared twice`))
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
