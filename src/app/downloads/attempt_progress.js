import { Attempt } from '../models/attempt.js'

/** How often a stage's progress is written onto its attempt, at most: often enough for a bar, without a write per chunk. */
export const PROGRESS_INTERVAL_MS = 500

/**
 * A download stage's progress, written onto the attempt its job runs: at
 * most every `PROGRESS_INTERVAL_MS`, and always the progress that completes
 * it, one write after another. The stage waits for the writes to settle
 * before it ends, so the job's next save closes the step after the last of
 * them: both write the attempt's steps. A write that fails is logged on the
 * attempt and does not fail the stage, as progress is shown, not kept.
 * See docs/design/downloads.md#starting-recording-and-listing.
 *
 * @example
 * const progress = await AttemptProgress.of(attemptId, { stage: 'fetch' })
 * progress.report({ done: 5242880, total: 10485760 })
 * await progress.settled()
 */
export class AttemptProgress {
  /** @type {Attempt} */
  #attempt
  /** @type {string} */
  #stage
  /** @type {() => number} */
  #now
  /** @type {number} when the last write was asked for, in ms */
  #recordedAt = -Infinity
  /** @type {Promise<void>} the last write, which the next one waits for */
  #writing = Promise.resolve()

  /**
   * @param {string} attemptId the attempt the stage's job runs
   * @param {object} options
   * @param {string} options.stage the stage's name, for the log
   * @param {() => number} [options.now] the clock in ms, replaceable in tests
   * @returns {Promise<AttemptProgress>}
   * @throws {import('../../lib/storage/index.js').RecordNotFoundError} when the attempt is gone
   */
  static async of (attemptId, { stage, now }) {
    return new AttemptProgress({ attempt: await Attempt.find(attemptId), stage, now })
  }

  /**
   * @param {object} options
   * @param {Attempt} options.attempt
   * @param {string} options.stage the stage's name, for the log
   * @param {() => number} [options.now] the clock in ms
   */
  constructor ({ attempt, stage, now = Date.now }) {
    this.#attempt = attempt
    this.#stage = stage
    this.#now = now
  }

  /**
   * Writes the progress onto the attempt, unless one was written less than
   * `PROGRESS_INTERVAL_MS` ago and this one does not complete the stage. It
   * does not wait for the write.
   *
   * @param {object} progress
   * @param {number} progress.done bytes
   * @param {number | null} [progress.total] bytes; null when the site does not say
   */
  report ({ done, total = null }) {
    const complete = total !== null && done === total
    if (!complete && this.#now() - this.#recordedAt < PROGRESS_INTERVAL_MS) return

    this.#recordedAt = this.#now()
    const previous = this.#writing
    this.#writing = this.#write({ done, total }, previous)
  }

  /**
   * @param {{ done: number, total: number | null }} progress
   * @param {Promise<void>} previous the write before it, which it waits for: both save the attempt's steps
   * @returns {Promise<void>} never rejects
   */
  async #write (progress, previous) {
    await previous
    try {
      await this.#attempt.recordProgress(progress)
    } catch (error) {
      // Progress is shown, not kept: a write that fails must not fail the stage.
      this.#attempt.logger().warn(`${this.#stage}: progress could not be recorded (${error.name})`, { stage: this.#stage })
    }
  }

  /** @returns {Promise<void>} once every write asked for has ended */
  async settled () {
    return this.#writing
  }
}
