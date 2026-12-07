/**
 * A bug in a page or a story: a view looks for its application context
 * where none was provided.
 *
 * @example
 * contextOf(document.createElement('div')) // throws ContextError
 */
export class ContextError extends Error {}
// Set on the prototype rather than read from the constructor, so the name
// survives minification.
ContextError.prototype.name = 'ContextError'
