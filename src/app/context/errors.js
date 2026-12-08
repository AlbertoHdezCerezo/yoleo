/**
 * A bug in how a page or a story set up its application context or its
 * vault: a view looks for its context where none was provided, or a mock
 * fixture does not validate.
 *
 * @example
 * contextOf(document.createElement('div')) // throws ContextError
 */
export class ContextError extends Error {}
// Set on the prototype rather than read from the constructor, so the name
// survives minification.
ContextError.prototype.name = 'ContextError'
