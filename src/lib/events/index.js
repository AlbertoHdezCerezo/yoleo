/**
 * What an event imports: the base classes and the errors. Wrong declarations
 * raise the declarations library's `DeclarationError`.
 *
 * @example
 * import { BaseEvent } from '../lib/events/index.js'
 */
export { BaseEvent } from './base_event.js'
export { BaseAnswer } from './base_answer.js'
export { EventError, ArgumentError, ValidationError } from './errors.js'
