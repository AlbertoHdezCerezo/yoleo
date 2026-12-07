/**
 * What an event imports: the base class, the replies any event can get
 * (with EventFailed's reasons), and the errors. Wrong declarations raise the
 * declarations library's `DeclarationError`, and broken rules are its
 * `ValidationError`s.
 *
 * @example
 * import { BaseEvent } from '../lib/events/index.js'
 */
export { BaseEvent } from './base_event.js'
export { EventRejected } from './event_rejected.js'
export { EventFailed, INTERNAL_REASON, NO_REPLY_REASON } from './event_failed.js'
export { EventError, ArgumentError } from './errors.js'
