import * as Attributes from '../attributes/index.js'
import { ArgumentError, AttributeError } from '../errors.js'

/**
 * A template's `this.stimulus`: single Stimulus attributes for the elements
 * of a component's template, written with the component's identifier and
 * validated against its definition. They go in an element's `stimulus`
 * option (`this.htmlTag('div', { stimulus: [...] })`).
 *
 * @example
 * this.htmlTag('ul', {
 *   stimulus: [this.stimulus.target('list'), this.stimulus.action('keydown', 'move'), this.stimulus.param('id', 'd-42')]
 * })
 * // data-yo-common--menu-target="list" data-action="keydown->yo-common--menu#move" data-yo-common--menu-id-param="d-42"
 * this.stimulus.action('scroll', 'followAnchor', { target: 'window', options: ['capture'] })
 * // data-action="scroll@window->yo-common--menu#followAnchor:capture"
 */
export class ComponentStimulusAttributes {
  /** @type {string} */
  #identifier
  /** @type {import('./definition.js').ComponentDefinition} */
  #definition

  /**
   * @param {string} identifier the component's identifier
   * @param {import('./definition.js').ComponentDefinition} definition the component's definition
   */
  constructor (identifier, definition) {
    this.#identifier = identifier
    this.#definition = definition
  }

  /**
   * @param {string} name one of the component's declared targets
   * @returns {Attributes.Stimulus.Target}
   * @throws {ArgumentError} when the component declares no target of that name
   */
  target (name) {
    this.#targetMustBeDeclared(name)
    try {
      return new Attributes.Stimulus.Target(this.#identifier, name)
    } catch (error) {
      if (!(error instanceof AttributeError)) throw error
      throw new ArgumentError({ message: `${this.#identifier}: ${error.message}`, component: this.#identifier, cause: error })
    }
  }

  /**
   * @param {string} event the event, with any filter (`keydown.enter`)
   * @param {string} method one of the component's methods
   * @param {object} [listening] how the event is listened to
   * @param {'window' | 'document'} [listening.target] a global target, for events that never reach the element (`resize`)
   * @param {string[]} [listening.options] Stimulus action options (`capture`, `passive`, …)
   * @returns {Attributes.Stimulus.Action}
   * @throws {ArgumentError} when the component has no method of that name, or the event, target or an option is invalid
   */
  action (event, method, { target, options } = {}) {
    const bound = boundMethodOf({ identifier: this.#identifier, definition: this.#definition }, method)
    try {
      return new Attributes.Stimulus.Action({ event, target, options, ...bound })
    } catch (error) {
      if (!(error instanceof AttributeError)) throw error
      throw new ArgumentError({ message: `${this.#identifier}: ${error.message}`, component: this.#identifier, cause: error })
    }
  }

  /**
   * @param {string} name camelCase, read as `event.params.<name>`
   * @param {string | number | boolean | unknown[] | Record<string, unknown>} value
   * @returns {Attributes.Stimulus.ActionParam}
   * @throws {ArgumentError} when the name or value is invalid
   */
  param (name, value) {
    try {
      return new Attributes.Stimulus.ActionParam(this.#identifier, name, value)
    } catch (error) {
      if (!(error instanceof AttributeError)) throw error
      throw new ArgumentError({ message: `${this.#identifier}: ${error.message}`, component: this.#identifier, cause: error })
    }
  }

  #targetMustBeDeclared (name) {
    const { targets } = this.#definition
    if (!targets.includes(name)) {
      this.#fail(`unknown target "${name}". Declared: ${targets.join(', ') || 'none'}`)
    }
  }

  #fail (message) {
    throw new ArgumentError({ message: `${this.#identifier}: ${message}`, component: this.#identifier })
  }
}

/**
 * One of a component's methods, with the component's identifier: what a
 * Stimulus action names, in `this.stimulus.action()` and in a child's
 * `actions` (`this.boundMethodToChildComponent()`).
 *
 * @param {{ identifier: string, definition: import('./definition.js').ComponentDefinition }} component
 * @param {string} name
 * @returns {import('./render_arguments.js').BoundMethod}
 * @throws {ArgumentError} when the component has no method of that name
 */
export function boundMethodOf ({ identifier, definition }, name) {
  if (!definition.definesMethod(name)) {
    throw new ArgumentError({ message: `${identifier}: has no method "${name}"`, component: identifier })
  }
  return { identifier, method: name }
}
