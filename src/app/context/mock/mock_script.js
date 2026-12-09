/**
 * One broadcast of a `MockScript`: the event, and how long after the step
 * before it (or after the script starts, for the first) it is published.
 *
 * @example
 * new MockStep({ afterMs: 600, event: new DownloadChanged({ download, attempt }, { sender: 'background' }) })
 */
export class MockStep {
  /** @type {number} */
  #afterMs
  /** @type {import('../../../lib/events/index.js').BaseEvent} */
  #event

  /**
   * @param {object} step
   * @param {number} step.afterMs
   * @param {import('../../../lib/events/index.js').BaseEvent} step.event valid, and replying to none
   */
  constructor ({ afterMs, event }) {
    this.#afterMs = afterMs
    this.#event = event
  }

  /** @returns {number} how long after the step before it the event is published */
  get afterMs () {
    return this.#afterMs
  }

  /** @returns {import('../../../lib/events/index.js').BaseEvent} the event published */
  get event () {
    return this.#event
  }
}

/**
 * Broadcasts a `MockApplicationContext` publishes one after the other, each
 * at its time, as the background would while it works (a download that
 * moves on). `MockApplicationContext#play` plays it.
 *
 * @example
 * context.play(new MockScript([new MockStep({ afterMs: 500, event })]))
 */
export class MockScript {
  /** @type {ReadonlyArray<MockStep>} */
  #steps

  /** @param {MockStep[]} steps in the order they are played */
  constructor (steps) {
    this.#steps = Object.freeze([...steps])
  }

  /** @returns {ReadonlyArray<MockStep>} the steps, in the order they are played */
  get steps () {
    return this.#steps
  }
}
