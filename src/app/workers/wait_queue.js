import { Job } from '../models/job.js'

/**
 * The jobs pending in one lane, and which goes next: the highest priority
 * first and, within a priority, the one queued first. It never skips the
 * first in line. See docs/design/workers.md.
 *
 * @example
 * const queue = new WaitQueue({ lane: 'fetch' })
 * const job = await queue.next() // a Job, or null when none is pending
 */
export class WaitQueue {
  /** @type {string} */
  #lane

  /**
   * @param {object} options
   * @param {string} options.lane the name of the lane whose jobs it orders
   */
  constructor ({ lane }) {
    this.#lane = lane
  }

  /** @returns {Promise<Job | null>} the job whose turn it is; null when none is pending in the lane */
  async next () {
    const pending = await Job.findByStatus('pending')
    const [first] = pending
      .filter(job => job.lane === this.#lane)
      .sort((one, other) => other.priority - one.priority || one.queuedAt.localeCompare(other.queuedAt))
    return first ?? null
  }
}
