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
 * The pipeline's default way to wait before a retry. When `signal` aborts,
 * the wait ends at once, rejected with the signal's reason.
 *
 * @param {number} ms
 * @param {AbortSignal} signal ends the wait early
 * @returns {Promise<void>} resolved once that many milliseconds have passed
 * @throws {unknown} `signal.reason`, as soon as the signal aborts
 */
export function wait (ms, signal) {
  return new Promise((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', stop)
      resolve()
    }, ms)

    if (signal.aborted) stop()
    else signal.addEventListener('abort', stop, { once: true })
  })
}
