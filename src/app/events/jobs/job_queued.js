import { BaseEvent } from '../../../lib/events/index.js'

/**
 * Published by a page that saved a job pending, so the background worker
 * pulls and starts it when its turn comes: the vault tells nobody when a job
 * is saved. It carries nothing, as the worker reads its waiting jobs from
 * the vault. See docs/design/workers.md#starting-in-the-background.
 *
 * @example
 * await job.save()
 * await context.publish(new JobQueued({}, { sender: context.sender }))
 */
export class JobQueued extends BaseEvent {
  static {
    this.named('jobs.queued')
  }
}
