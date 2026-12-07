/**
 * How events travel between YoLeo's pages and its background: a page's
 * MessageClient sends an event and gets its reply, the background's
 * EventRouter handles it, and its EventBroadcaster sends events to every
 * open page. See docs/design/messaging.md.
 *
 * @example
 * import { MessageClient } from '../lib/messaging/index.js'
 */
export { MessageClient } from './message_client.js'
export { EventRouter } from './event_router.js'
export { EventBroadcaster } from './event_broadcaster.js'
export { MessagingError } from './errors.js'
