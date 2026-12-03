import * as Attributes from '../attributes/index.js'
import { ArgumentError, AttributeError } from '../errors.js'

/**
 * A component's `this.stimulus`: single Stimulus attributes for the elements
 * of its template, written with the component's identifier and validated
 * against its definition. They go in an element's `stimulus` option
 * (`this.htmlTag('div', { stimulus: [...] })`).
 *
 * @example
 * this.htmlTag('div', {
 *   stimulus: [this.stimulus.target('list'), this.stimulus.action('keydown', 'move'), this.stimulus.param('id', 'd-42')]
 * })
 * // data-yo-common--menu-target="list" data-action="keydown->yo-common--menu#move" data-yo-common--menu-id-param="d-42"
 */
export class ComponentStimulusAttributes {
  /** @type {import('./component.js').Component} */
  #component
  /** @type {string[]} */
  #targets

  /**
   * @param {import('./component.js').Component} component the component instance
   * @param {string[]} targets the targets its definition declares
   */
  constructor (component, targets) {
    this.#component = component
    this.#targets = targets
  }

  /**
   * @param {string} name one of the component's declared targets
   * @returns {Attributes.Stimulus.Target}
   * @throws {ArgumentError} when the component declares no target of that name
   */
  target (name) {
    const { identifier } = this.#component
    if (!this.#targets.includes(name)) {
      throw new ArgumentError({ message: `${identifier}: unknown target "${name}". Declared: ${this.#targets.join(', ') || 'none'}`, component: identifier })
    }
    try {
      return new Attributes.Stimulus.Target(identifier, name)
    } catch (error) {
      if (!(error instanceof AttributeError)) throw error
      throw new ArgumentError({ message: `${identifier}: ${error.message}`, component: identifier, cause: error })
    }
  }

  /**
   * @param {string} event the event, with any filter (`keydown.enter`)
   * @param {string} method one of the component's methods
   * @returns {Attributes.Stimulus.Action}
   * @throws {ArgumentError} when the component has no method of that name, or the event is invalid
   */
  action (event, method) {
    const { identifier } = this.#component
    const bound = this.#component.boundMethodToChildComponent(method)
    try {
      return new Attributes.Stimulus.Action({ event, ...bound })
    } catch (error) {
      if (!(error instanceof AttributeError)) throw error
      throw new ArgumentError({ message: `${identifier}: ${error.message}`, component: identifier, cause: error })
    }
  }

  /**
   * @param {string} name camelCase, read as `event.params.<name>`
   * @param {string | number | boolean | unknown[] | Record<string, unknown>} value
   * @returns {Attributes.Stimulus.ActionParam}
   * @throws {ArgumentError} when the name or value is invalid
   */
  param (name, value) {
    const { identifier } = this.#component
    try {
      return new Attributes.Stimulus.ActionParam(identifier, name, value)
    } catch (error) {
      if (!(error instanceof AttributeError)) throw error
      throw new ArgumentError({ message: `${identifier}: ${error.message}`, component: identifier, cause: error })
    }
  }
}
