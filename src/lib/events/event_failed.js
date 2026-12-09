import { BaseEvent } from './base_event.js'

/** The reason of a failure in YoLeo itself: a bug, an unexpected exception. */
export const INTERNAL_REASON = 'INTERNAL'

/** The reason when no reply came: the background stopped, or did not reply in time. */
export const NO_REPLY_REASON = 'NO_REPLY'

/**
 * The reply when something went wrong in YoLeo while handling an event. Any
 * event can get it, so it comes with the library. It always replies to an
 * event: without `replyTo` it is not valid.
 *
 * @example
 * new EventFailed({ reason: 'INTERNAL' }, { replyTo: start.eventId, sender: 'manager' })
 */
export class EventFailed extends BaseEvent {
  static {
    this.named('event.failed')
    this.field('reason', String, { required: true, in: [INTERNAL_REASON, NO_REPLY_REASON] })
    this.validates('repliesToAnEvent')
  }

  /**
   * It replies to an event.
   *
   * @param {import('../declarations/validation_errors.js').ValidationErrors} errors
   */
  repliesToAnEvent (errors) {
    if (this.replyTo === null) errors.add(null, 'repliesToAnEvent')
  }
}
