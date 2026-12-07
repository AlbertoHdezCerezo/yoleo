const MILLISECONDS_PER_SECOND = 1000

/**
 * How long the pipeline waits before each automatic retry of a stage that
 * failed for a transient reason (PE-6): one delay per retry, so a stage is
 * retried as many times as there are delays. The longest stays well under
 * the 30 s after which Chrome may stop an idle background.
 *
 * @type {readonly number[]}
 */
export const RETRY_DELAYS_MS = Object.freeze([2, 5, 10].map(seconds => seconds * MILLISECONDS_PER_SECOND))

/**
 * The pipeline's default way to wait before a retry.
 *
 * @param {number} ms
 * @returns {Promise<void>} resolved once that many milliseconds have passed
 */
export function wait (ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}
