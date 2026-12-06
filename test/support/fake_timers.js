import { jest } from '@jest/globals'

/** How far each step moves Jest's fake clock while waiting for a promise. */
const STEP_MS = 500

/**
 * Waits for a promise that waits on timers (retries, read-backs, a stream's
 * pieces), moving Jest's fake clock on step by step until it settles.
 * Expects `jest.useFakeTimers()` with `setImmediate` left real.
 *
 * @template T
 * @param {Promise<T>} promise
 * @param {number} [steps] how many steps at most, so a promise that never settles fails the spec
 * @returns {Promise<T>} the promise, settled
 */
export async function settled (promise, steps = 1000) {
  let done = false
  promise.then(() => { done = true }, () => { done = true })
  const drive = async (left) => {
    if (done || left === 0) return
    await jest.advanceTimersByTimeAsync(STEP_MS)
    return drive(left - 1)
  }
  await drive(steps)
  return promise
}
