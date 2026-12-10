/**
 * Stands in for the background's `EventBroadcaster`: it keeps every event
 * published to the open pages, in order, for a spec to read.
 *
 * @example
 * const broadcaster = new FakeBroadcaster()
 * await broadcaster.publish(new DownloadChanged({ download, attempt }, { sender: 'background' }))
 * broadcaster.published // [DownloadChanged]
 */
export class FakeBroadcaster {
  /** @type {import('../../../src/lib/events/index.js').BaseEvent[]} */
  published = []

  /** @param {import('../../../src/lib/events/index.js').BaseEvent} event */
  async publish (event) {
    this.published.push(event)
  }
}
