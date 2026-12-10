/**
 * A manager does not define `call`: a bug. `BaseManager#call` throws it.
 *
 * @example
 * class ListManager extends BaseManager {}
 * await ListManager.call() // throws NotImplementedError
 */
export class NotImplementedError extends Error {}
// Set on the prototype rather than read from the constructor, so the name
// survives minification.
NotImplementedError.prototype.name = 'NotImplementedError'
