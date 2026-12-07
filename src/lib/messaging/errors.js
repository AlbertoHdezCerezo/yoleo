/**
 * A bug in code that uses the messaging library: two handlers for one event
 * name, or an event broadcast that is not valid or that replies to another.
 *
 * @example
 * router.handle('downloads.start', start)
 * router.handle('downloads.start', startAgain) // throws MessagingError
 */
export class MessagingError extends Error {}
// Set on the prototype rather than read from the constructor, so the name
// survives minification.
MessagingError.prototype.name = 'MessagingError'
