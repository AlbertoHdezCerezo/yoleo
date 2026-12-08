/**
 * The states of a download's attempt, in the reader's words: the ones
 * `StateLabel.forDownload` draws. Kept apart from `Attempt` so `Download`,
 * which `Attempt` imports, can declare its own `state` with them.
 * See docs/design/models.md#attempt.
 */
export const AttemptState = Object.freeze({
  QUEUED: 'queued',
  READING: 'reading',
  SENDING: 'sending',
  PAUSED: 'paused',
  CANCELLED: 'cancelled',
  INTERRUPTED: 'interrupted',
  FAILED: 'failed',
  ON_YOUR_REMARKABLE: 'onYourRemarkable'
})

/** Every state an attempt can be in. */
export const ATTEMPT_STATES = Object.freeze(Object.values(AttemptState))

/** The states an attempt ends in: nothing is recorded on it afterwards but its log. */
export const FINISHED_ATTEMPT_STATES = Object.freeze([
  AttemptState.CANCELLED,
  AttemptState.INTERRUPTED,
  AttemptState.FAILED,
  AttemptState.ON_YOUR_REMARKABLE
])
