import * as Attributes from '../attributes/index.js'
import { ArgumentError, AttributeError } from '../errors.js'
import { HtmlTag } from '../html/html_tag.js'

// The identifier prefix every component shares; data-component leaves it out.
const IDENTIFIER_PREFIX = /^yo-/

/**
 * A component's HtmlTag: the tag, classes and attributes of its element,
 * built from its definition and its render arguments in layers, the
 * caller's arguments last:
 * 1. its identity, from the identifier: `data-component` and `data-controller`;
 * 2. its definition: classes, attributes, ARIA, data, each variant's data
 *    attribute, and its actions;
 * 3. the caller's id, classes, attributes, ARIA and data.
 *
 * Each action runs, on each of its events, the component's own method of that
 * name, then the caller's methods in the order passed. The Stimulus values
 * are not part of it: the component's directive writes those (see
 * component_directive.js).
 *
 * @param {{ identifier: string, definition: import('./definition.js').ComponentDefinition }} component
 * @param {import('./render_arguments.js').ComponentRenderArguments} renderArguments
 * @returns {HtmlTag}
 * @throws {ArgumentError} when the attribute classes refuse a name or value
 */
export function componentHtmlTagFor ({ identifier, definition }, renderArguments) {
  try {
    return HtmlTag.from({
      tag: renderArguments.tag,
      classes: definition.classesFor(renderArguments),
      attributes: definition.attributesFor(renderArguments),
      aria: definition.ariaFor(renderArguments),
      data: { ...definition.dataFor(renderArguments), component: identifier.replace(IDENTIFIER_PREFIX, '') },
      stimulus: [
        new Attributes.Stimulus.Controller(identifier),
        ...stimulusActionsFor({
          identifier,
          eventsByAction: definition.actions,
          callerMethodsByAction: renderArguments.actions
        })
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
 * The component's `data-action`: one Stimulus action per event and method.
 * For each action the component declares, on each of its events, the
 * component's own method of the action's name runs first, then the methods
 * the caller hooked into that action, in the order passed.
 *
 * @example
 * // Button declares this.actions({ press: 'click' }) and has a press() method;
 * // its caller passes actions: { press: [validate, start] }, two of its own methods
 * stimulusActionsFor({
 *   identifier: 'yo-common--button',
 *   eventsByAction: { press: ['click'] },
 *   callerMethodsByAction: { press: [validate, start] }
 * })
 * // data-action="click->yo-common--button#press
 * //              click->yo-downloads--new-download#validate
 * //              click->yo-downloads--new-download#start"
 *
 * @param {object} actions
 * @param {string} actions.identifier the component's identifier
 * @param {Record<string, string[]>} actions.eventsByAction each action the component
 *   declares → the events that trigger it
 * @param {Record<string, import('./render_arguments.js').BoundMethod | import('./render_arguments.js').BoundMethod[]>} actions.callerMethodsByAction
 *   each action the caller hooked into → its method, or its methods in order
 * @returns {Attributes.Stimulus.Action[]}
 */
function stimulusActionsFor ({ identifier, eventsByAction, callerMethodsByAction }) {
  return Object.entries(eventsByAction).flatMap(([action, events]) => {
    const componentMethod = { identifier, method: action }
    const callerMethods = [callerMethodsByAction[action] ?? []].flat()
    const methods = [componentMethod, ...callerMethods]
    return events.flatMap(event => methods.map(method => new Attributes.Stimulus.Action({ event, ...method })))
  })
}
