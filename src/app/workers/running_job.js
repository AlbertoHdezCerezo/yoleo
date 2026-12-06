/** @typedef {import('../../lib/pipeline/index.js').Interruption} Interruption */

/**
 * A job running in a lane: the controller that pauses or cancels its run,
 * the last status its pipeline reported, and when its slot is freed. The
 * lane keeps one per running job, so the background worker knows the stage
 * a job is in without reading the vault. See docs/design/workers.md.
 *
 * @example
 * const running = lane.occupy(job.id)
 * pipeline.run(job, { logger, signal: running.signal, onChange: ({ status }) => running.record(status) })
 * running.interrupt(new Pause())
 * await running.freed
 */
export class RunningJob {
  #controller = new AbortController()
  /** @type {string | null} */
  #step = null
  /** @type {() => void} */
  #free
  /** @type {Promise<void>} */
  #freed = new Promise(resolve => { this.#free = resolve })

  /** @returns {AbortSignal} what its run listens to; aborts with the interruption */
  get signal () {
    return this.#controller.signal
  }

  /** @returns {string | null} the last status its pipeline reported (`'running:fetch'`); null until the first */
  get step () {
    return this.#step
  }

  /** @returns {Interruption | null} the pause or cancel it was asked for; null when none */
  get interruption () {
    return this.signal.aborted ? this.signal.reason : null
  }

  /** @returns {Promise<void>} resolved once its slot is freed: it has left the lane, and is saved */
  get freed () {
    return this.#freed
  }

  /** @param {string} step a status its pipeline reported */
  record (step) {
    this.#step = step
  }

  /**
   * Asks its run to stop; only the first request counts.
   *
   * @param {Interruption} interruption
   */
  interrupt (interruption) {
    this.#controller.abort(interruption)
  }

  /** Marks its slot as freed. */
  free () {
    this.#free()
  }
}
