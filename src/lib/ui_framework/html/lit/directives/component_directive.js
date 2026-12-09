import { noChange, render } from 'lit-html'
import { Directive, directive } from 'lit-html/directive.js'
import * as Attributes from '../../../attributes/index.js'
import { writeChangedAttributes } from './attributes_directive.js'
import { componentHtmlTagFor } from '../../../component/html_tag.js'
import { ComponentRenderArguments } from '../../../component/render_arguments.js'

/** @type {WeakMap<Element, ComponentDirective>} each component's element → the directive that writes it */
const directives = new WeakMap()

// How many ids components have been given on this page, so each one is new.
let generatedIds = 0

/**
 * The one thing that writes a component's element: its attributes, and the
 * component's template inside it. Nothing else does, not even the parent's
 * template, which only places the empty element with this directive on it.
 * lit keeps it for as long as the element is in its parent's template, so it
 * renders again in two cases:
 * - the parent renders again and passes new arguments (`update`);
 * - one of the component's values changes, the component's own controller
 *   tells it (`refresh`).
 *
 * It keeps the current value of every value and variant. A value the parent
 * changed since its previous render wins; one it passes unchanged keeps what
 * the component set itself, so a menu stays open when its parent renders
 * again for another reason. Values are written as Stimulus value attributes
 * only when the parent changes them; when the component changes one,
 * Stimulus has written it already.
 *
 * A component whose parent gives it no id gets one, `<identifier>-<n>`,
 * made on its first render and kept, so its template and its declaration
 * functions can point at it (`${this.id}-hint`) from the start.
 */
class ComponentDirective extends Directive {
  /** @type {typeof import('../../../component/base_component.js').BaseComponent} */
  #component
  /** @type {Element} */
  #element
  /** @type {import('../../../component/render_arguments.js').PassedRenderArguments} what the parent passed last */
  #passed
  /** @type {ComponentRenderArguments | undefined} the render arguments of what the parent passed last */
  #parentArguments
  /** @type {Record<string, unknown>} the current value of every value and variant, by name */
  #values = {}
  /** @type {Record<string, string>} the attributes the last render wrote */
  #attributes = {}
  /** @type {{ propsChanged?: Function } | undefined} the component's controller, once Stimulus has created it */
  #controller
  /** @type {string | undefined} the id it gave the element, made the first time the parent gave none */
  #ownId
  /** @type {string[]} the names of the component's values and variants */
  #valueNames = []

  /**
   * @returns {typeof noChange} the directive writes the element itself, in `update`
   */
  render () {
    return noChange
  }

  /**
   * The parent rendered: takes its new arguments, the values it changed, and
   * renders the element. Like `refresh`, it keeps them only once the render
   * succeeds; a failure raises in the parent's render.
   *
   * @param {import('lit-html/directive.js').ElementPart} part
   * @param {[typeof import('../../../component/base_component.js').BaseComponent, import('../../../component/render_arguments.js').PassedRenderArguments, ComponentRenderArguments, import('../../html_tag.js').HtmlTag]} args
   *   the component, what the parent passed, its render arguments and the HtmlTag built from them
   * @returns {typeof noChange}
   */
  update ({ element }, [component, passed, parentArguments, parentHtmlTag]) {
    if (component !== this.#component) this.#startOver(component, element)
    const previous = this.#parentArguments
    const changed = this.#valueNames.filter(name => !previous || !sameValue(parentArguments[name], previous[name]))
    const values = { ...this.#values, ...Object.fromEntries(changed.map(name => [name, parentArguments[name]])) }

    // What render() built holds the parent's values and, when the parent gives one, its id.
    if (this.#hasValuesOfItsOwn(values, parentArguments)) this.#render(this.#argumentsWith(values, passed))
    else if (parentArguments.id === undefined) this.#render(parentArguments.withId(this.#generatedId()))
    else this.#render(parentArguments, parentHtmlTag)

    this.#values = values
    this.#passed = passed
    this.#parentArguments = parentArguments
    this.#writeValues(changed)

    if (previous && propsDiffer(parentArguments.props, previous.props)) {
      this.#controller?.propsChanged?.(parentArguments.props, previous.props)
    }
    return noChange
  }

  /** @returns {Record<string, unknown>} the props the parent passed last */
  get props () {
    return this.#parentArguments.props
  }

  /** @returns {string[]} the names of the component's values and variants */
  get valueNames () {
    return this.#valueNames
  }

  /**
   * Links the component's controller, which tells the directive when a value
   * changes, and is told when the props change.
   *
   * @param {{ propsChanged?: Function }} controller
   */
  attach (controller) {
    this.#controller = controller
  }

  /**
   * The component's values changed: renders the element again with them.
   * Nothing happens when they are the ones it rendered last. When they can't
   * be rendered (a rule of the component's they break, an error in its
   * template), it throws before writing anything, so the element keeps its
   * last render, and the values it keeps are still the ones of that render.
   *
   * @param {Record<string, unknown>} values the current value of every value and variant, by name
   * @throws {Error} when the element can't be rendered with them
   */
  refresh (values) {
    if (this.#valueNames.every(name => sameValue(values[name], this.#values[name]))) return
    const next = { ...this.#values, ...values }
    this.#render(this.#argumentsWith(next))
    this.#values = next
  }

  // A different component in the same place of the parent's template: nothing of the previous one carries over,
  // except the attributes it wrote, so the next render removes the ones the new component doesn't write.
  #startOver (component, element) {
    this.#component = component
    this.#valueNames = component.definition.valueDeclarations.map(({ name }) => name)
    this.#element = element
    this.#parentArguments = undefined
    this.#values = {}
    this.#controller = undefined
    this.#ownId = undefined
    directives.set(element, this)
  }

  /**
   * @param {Record<string, unknown>} values every value and variant by name
   * @param {ComponentRenderArguments} parentArguments
   * @returns {boolean} whether a value differs from what the parent passed: one the component set itself
   */
  #hasValuesOfItsOwn (values, parentArguments) {
    return this.#valueNames.some(name => !sameValue(values[name], parentArguments[name]))
  }

  /**
   * @param {Record<string, unknown>} values every value and variant by name
   * @param {import('../../../component/render_arguments.js').PassedRenderArguments} [passed] what the parent passed; the last by default
   * @returns {ComponentRenderArguments} what the parent passed, with the values and the element's id
   */
  #argumentsWith (values, passed = this.#passed) {
    const { definition } = this.#component
    const current = declarations => Object.fromEntries(declarations.map(({ name }) => [name, values[name]]))
    const id = passed.id ?? this.#generatedId()
    return new ComponentRenderArguments(this.#component, {
      ...passed,
      id,
      ...current(definition.variants),
      values: current(definition.values)
    })
  }

  /** @returns {string} the id it gives the element when the parent gives none, made once */
  #generatedId () {
    this.#ownId ??= `${this.#component.identifier}-${++generatedIds}`
    return this.#ownId
  }

  /**
   * Builds the element's attributes and the template's content first, and
   * writes them only then: a failure leaves the element as it was.
   *
   * @param {ComponentRenderArguments} renderArguments
   * @param {import('../../html_tag.js').HtmlTag} [htmlTag] already built from them
   */
  #render (renderArguments, htmlTag = componentHtmlTagFor(this.#component, renderArguments)) {
    const content = this.#component.template.call(renderArguments)
    this.#attributes = writeChangedAttributes(this.#element, this.#attributes, htmlTag.domAttributes)
    render(content, this.#element)
  }

  /**
   * Writes the Stimulus value attributes of the values the parent changed:
   * a variant's always, a value's when the parent passes it (without one,
   * Stimulus reads the declared default).
   *
   * @param {string[]} names
   */
  #writeValues (names) {
    const { identifier, definition } = this.#component
    names.forEach(name => {
      const { type } = definition.valueDeclarations.find(declaration => declaration.name === name)
      const value = new Attributes.Stimulus.Value(identifier, name, this.#values[name], type)
      const isVariant = definition.variants.some(variant => variant.name === name)
      if (isVariant || this.#parentArguments.values[name] !== undefined) {
        this.#element.setAttribute(value.domAttributeName, value.domAttributeValue)
      } else {
        this.#element.removeAttribute(value.domAttributeName)
      }
    })
  }
}

/**
 * The lit directive that writes a component's element. `BaseComponent.render()`
 * places it on the element as the `directive` of a tag with nothing else.
 */
export const componentDirective = directive(ComponentDirective)

/**
 * @param {Element} element
 * @returns {ComponentDirective | undefined} the directive that writes a component's element, if a parent's template rendered it
 */
export function componentDirectiveOf (element) {
  return directives.get(element)
}

// Values are compared by what they hold: Stimulus reads arrays and objects as new ones every time.
function sameValue (value, other) {
  return Object.is(value, other) || JSON.stringify(value) === JSON.stringify(other)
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
