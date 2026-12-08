import { BaseEvent } from '../../../lib/events/index.js'

/** The reply when no account is connected: the user sets YoLeo up first (DL-15). */
export class NoAccount extends BaseEvent {
  static {
    this.named('account.noAccount')
  }
}
