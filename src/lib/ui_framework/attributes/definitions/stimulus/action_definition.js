import { IncompatibleValueError, describe } from '../../../errors.js'
import { BaseStimulusDefinition, IDENTIFIER } from './base_stimulus_definition.js'

const OPTIONS = ['stop', 'prevent', 'self', 'once', 'capture', 'passive', '!passive']
const GLOBAL_TARGETS = ['window', 'document']
const KEY_MODIFIERS = ['meta', 'ctrl', 'alt', 'shift']
// Stimulus's default key names for key filters, besides letters and digits.
const NAMED_KEYS = ['enter', 'tab', 'esc', 'space', 'up', 'down', 'left', 'right', 'home', 'end', 'page_up', 'page_down']
const KEYS = [...NAMED_KEYS, ...'abcdefghijklmnopqrstuvwxyz0123456789']

const DOM_EVENT = /^[a-zA-Z][a-zA-Z0-9]*$/
const COMPONENT_EVENT = new RegExp(`^${IDENTIFIER.source.slice(1, -1)}:[a-zA-Z][a-zA-Z0-9]*(?:-[a-zA-Z0-9]+)*$`)
const KEY_EVENT = /^(?:keydown|keyup|keypress)\.(.*)$/
const METHOD = /^[A-Za-z_$][\w$]*$/

/**
 * @typedef {object} StimulusActionFields
 * @property {string} event a DOM event (`click`), a component event
 *   (`yo-ui--dialog:close`) or a key filter (`keydown.enter`, `keydown.ctrl+s`)
 * @property {'window' | 'document'} [target] listen on a global target
 * @property {string} identifier the controller's identifier
 * @property {string} method the controller method to call
 * @property {string[]} options Stimulus action options (`prevent`, `once`, …)
 */

/**
 * The `data-action` text Stimulus parses: `keydown.enter@window->yo-ui--menu#choose:prevent`.
 *
 * @param {StimulusActionFields} action
 * @returns {string}
 */
function actionDataAttributeValue ({ event, target, identifier, method, options }) {
  const globalTarget = target ? `@${target}` : ''
  const suffix = options.map((option) => `:${option}`).join('')
  return `${event}${globalTarget}->${identifier}#${method}${suffix}`
}

/**
 * Stimulus's rules for `data-action`: the descriptor syntax (event, key
 * filter, global target, method and options), one private method per rule,
 * checked in order. Several descriptors per element, run in order.
 */
class StimulusActionDefinition extends BaseStimulusDefinition {
  /** @returns {boolean} */
  get acceptsMultipleValues () {
    return true
  }

  /**
   * @param {StimulusActionFields} action
   * @returns {string} the descriptor
   * @throws {IncompatibleValueError} when any part breaks Stimulus's rules
   * @throws {import('../../../errors.js').AttributeError} when the identifier is invalid
   */
  coerceValue (action) {
    const descriptor = actionDataAttributeValue(action)
    this.usesACompatibleIdentifier(action.identifier)
    this.#validateEvent(action, descriptor)
    this.#validateKeyFilter(action, descriptor)
    this.#validateGlobalTarget(action, descriptor)
    this.#validateMethodName(action, descriptor)
    this.#validateOptions(action, descriptor)
    return descriptor
  }

  #validateEvent ({ event }, descriptor) {
    if ([DOM_EVENT, COMPONENT_EVENT, KEY_EVENT].some((pattern) => pattern.test(event ?? ''))) return
    throw new IncompatibleValueError({
      message: `"${descriptor}": event ${describe(event)} must be a DOM event name ("click"), a component event ("<identifier>:<name>") or a key filter ("keydown.enter")`,
      value: event
    })
  }

  #validateKeyFilter ({ event }, descriptor) {
    const [, filter] = event.match(KEY_EVENT) ?? []
    if (filter === undefined) return
    const modifiers = filter.split('+')
    const key = modifiers.pop()
    const known = KEYS.includes(key) &&
      modifiers.every((modifier) => KEY_MODIFIERS.includes(modifier)) &&
      new Set(modifiers).size === modifiers.length
    if (known) return
    throw new IncompatibleValueError({
      message: `"${descriptor}": unknown key filter "${filter}" (keys: ${[...NAMED_KEYS, 'a-z', '0-9'].join(', ')}; modifiers: ${KEY_MODIFIERS.join(', ')})`,
      value: filter
    })
  }

  #validateGlobalTarget ({ target }, descriptor) {
    if (target === undefined || GLOBAL_TARGETS.includes(target)) return
    throw new IncompatibleValueError({
      message: `"${descriptor}": unknown target ${describe(target)} (allowed: ${GLOBAL_TARGETS.join(', ')})`,
      value: target
    })
  }

  #validateMethodName ({ method }, descriptor) {
    if (METHOD.test(method ?? '')) return
    throw new IncompatibleValueError({
      message: `"${descriptor}": method ${describe(method)} is not a valid method name`,
      value: method
    })
  }

  #validateOptions ({ options }, descriptor) {
    const unknown = options.find((option) => !OPTIONS.includes(option))
    if (unknown === undefined) return
    throw new IncompatibleValueError({
      message: `"${descriptor}": unknown option "${unknown}" (allowed: ${OPTIONS.join(', ')})`,
      value: unknown
    })
  }
}

export const actionDefinition = new StimulusActionDefinition()
