import { BaseEvent } from '../../../lib/events/index.js'

/** YoLeo can reach its account in the reMarkable cloud. */
export const CONNECTED = 'connected'

/** reMarkable does not answer: published by the cloud's status check, later. */
const NOT_CONNECTED = 'notConnected'

/** YoLeo has no account, or its access to it was lost. */
export const NO_ACCESS = 'noAccess'

/**
 * Published to every open page when the state of YoLeo's connection to the
 * reMarkable cloud changes, so the cloud's status indicator follows it:
 * connecting an account makes it `connected`, unpairing it `noAccess`. The
 * Account managers publish it from the page that called them.
 *
 * @example
 * await context.publish(new CloudStatusChanged({ state: CONNECTED }, { sender: context.sender }))
 */
export class CloudStatusChanged extends BaseEvent {
  static {
    this.named('cloud.statusChanged')
    this.field('state', String, { required: true, in: [CONNECTED, NOT_CONNECTED, NO_ACCESS] })
  }
}
