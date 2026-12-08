import { ContextError } from './errors.js'

/**
 * What a view talks to the background and the other pages through: the
 * page it runs in, an event and its reply, and broadcasts, received and
 * published. A `MessageClient` is one; so is a `MockApplicationContext`. See docs/design/messaging.md#application-context.
 *
 * @typedef {object} ApplicationContext
 * @property {import('../../lib/events/base_event.js').EventSender} sender the page
 * @property {(event: import('../../lib/events/index.js').BaseEvent, replies: Array<typeof import('../../lib/events/index.js').BaseEvent>) => Promise<import('../../lib/events/index.js').BaseEvent>} send
 *   resolves with the reply, never rejects
 * @property {(Event: typeof import('../../lib/events/index.js').BaseEvent, handler: (event: import('../../lib/events/index.js').BaseEvent) => void) => () => void} subscribe
 *   returns the function that ends the subscription
 * @property {(event: import('../../lib/events/index.js').BaseEvent) => Promise<void> | void} publish
 *   broadcasts the event to the other open pages, for a page manager whose work changes what they show
 */

/** @type {WeakMap<Element, ApplicationContext>} the element each context was provided to */
const contexts = new WeakMap()

/**
 * Ties an application context to an element: every view inside it finds it
 * with `contextOf`. A page provides its `MessageClient` to its `body`; a
 * story, a `MockApplicationContext` to its container, so two stories on one
 * docs page keep their own.
 *
 * @example
 * provideContext(document.body, new MessageClient({ runtime, sender: 'popup', logger }))
 *
 * @param {Element} element
 * @param {ApplicationContext} context
 */
export function provideContext (element, context) {
  contexts.set(element, context)
}

/**
 * The application context of the nearest element, the element itself
 * included, that one was provided to.
 *
 * @example
 * connect () { this.#context = contextOf(this.element) }
 *
 * @param {Element} element a view's element
 * @returns {ApplicationContext}
 * @throws {ContextError} when no element up to the document's root has one: the page or the story forgot to provide it
 */
export function contextOf (element) {
  if (contexts.has(element)) return contexts.get(element)
  if (element.parentElement === null) throw new ContextError(`No application context was provided to <${element.localName}> or above it`)

  return contextOf(element.parentElement)
}
