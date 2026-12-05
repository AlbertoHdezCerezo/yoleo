/**
 * Base class of the errors the events library raises. An event's wrong
 * declarations raise the declarations library's DeclarationError instead,
 * and a broken rule of its values is a `ValidationError`, shared with the
 * model library.
 *
 * @example
 * try {
 *   new DownloadChanged({ stauts: 'queued' }, { sender: 'background' })
 * } catch (error) {
 *   error instanceof EventError // true
 * }
 */
export class EventError extends Error {}
// Set on the prototype rather than read from the constructor, so the names
// survive minification.
EventError.prototype.name = 'EventError'

/** A caller passes an event something it does not declare, or a message meant for another event. */
export class ArgumentError extends EventError {}
ArgumentError.prototype.name = 'ArgumentError'

export { ValidationError } from '../model/index.js'
