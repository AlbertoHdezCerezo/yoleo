import { CancelDownloads } from '../../events/downloads/cancel_downloads.js'
import { ClearHistory } from '../../events/downloads/clear_history.js'
import { DownloadChanged } from '../../events/downloads/download_changed.js'
import { DownloadsRemoved } from '../../events/downloads/downloads_removed.js'
import { DownloadsUpdated, NOT_FOUND_REASON, WRONG_STATE_REASON } from '../../events/downloads/downloads_updated.js'
import { PauseDownloads } from '../../events/downloads/pause_downloads.js'
import { RemoveDownloads } from '../../events/downloads/remove_downloads.js'
import { RestartDownloads } from '../../events/downloads/restart_downloads.js'
import { ResumeDownloads } from '../../events/downloads/resume_downloads.js'
import { UNFINISHED_REASON } from '../../managers/downloads/remove_manager.js'
import { NO_ACCOUNT_REASON, NOT_RETRYABLE_REASON } from '../../managers/downloads/restart_manager.js'
import { Attempt } from '../../models/attempt.js'
import { AttemptState } from '../../models/attempt_states.js'
import { Download } from '../../models/download.js'
import { DownloadStateError } from '../../models/errors.js'
import { BatchFailure } from '../../../lib/managers/index.js'
import { RecordNotFoundError } from '../../../lib/storage/index.js'
import { STAGES, stateFor } from './download_progress.js'
import { MockScript, MockStep } from './mock_script.js'

const { QUEUED, READING, SENDING, PAUSED, CANCELLED, INTERRUPTED, FAILED, ON_YOUR_REMARKABLE } = AttemptState

/** The states an attempt can be paused in: under way. */
const PAUSABLE_STATES = Object.freeze([QUEUED, READING, SENDING])
/** The states an attempt can be resumed from (UC10, UC35). */
const RESUMABLE_STATES = Object.freeze([PAUSED, INTERRUPTED])
/** The states an attempt can be cancelled in: unfinished. */
const CANCELLABLE_STATES = Object.freeze([QUEUED, READING, SENDING, PAUSED])

/** @typedef {import('../../../lib/events/index.js').BaseEvent} BaseEvent */

/** @returns {Date} */
const systemClock = () => new Date()

/**
 * The mock's answers to the Downloads managers that act on downloads, for
 * the stories and specs of the Downloads view, until the managers' `run`
 * exist. They change the story's vault through the models, as the real
 * managers will: pausing, resuming and cancelling change the latest
 * attempt's state, and its download's; restarting begins a new attempt;
 * removing and clearing destroy downloads with their attempts. Each download
 * changed is published as a `DownloadChanged`, the ones removed as one
 * `DownloadsRemoved`, once the reply is delivered, so a view's broadcast
 * handler never changes the reply.
 *
 * A batch goes download by download and never stops at a failure (SH-5): an
 * id the vault doesn't know fails with `NOT_FOUND`; a pause, resume or
 * cancel its state doesn't allow with `WRONG_STATE`; a restart the model
 * refuses with `NOT_RETRYABLE`, or `NO_ACCOUNT` when the new attempt failed
 * at once (DL-15); removing a download under way with `UNFINISHED`. Nothing
 * moves an attempt on by itself: there is no worker, so a `DownloadProgress`
 * plays one download moving.
 *
 * @example
 * // a story's parameters
 * applicationContext: {
 *   setUp: (context) => new DownloadsAnswers({ context }).register()
 * }
 */
export class DownloadsAnswers {
  /** @type {import('./mock_application_context.js').MockApplicationContext} */
  #context
  /** @type {() => Date} */
  #now

  /**
   * @param {object} options
   * @param {import('./mock_application_context.js').MockApplicationContext} options.context the one to answer in
   * @param {() => Date} [options.now] the clock, replaceable in specs
   */
  constructor ({ context, now = systemClock }) {
    this.#context = context
    this.#now = now
  }

  /**
   * Sets the context's answers to `PauseDownloads`, `ResumeDownloads`,
   * `CancelDownloads`, `RestartDownloads`, `RemoveDownloads` and `ClearHistory`.
   */
  register () {
    this.#context.answer(PauseDownloads, event => this.#change(event, PAUSABLE_STATES, attempt => this.#stop(attempt, PAUSED)))
    this.#context.answer(ResumeDownloads, event => this.#change(event, RESUMABLE_STATES, attempt => this.#resume(attempt)))
    this.#context.answer(CancelDownloads, event => this.#change(event, CANCELLABLE_STATES, attempt => this.#stop(attempt, CANCELLED)))
    this.#context.answer(RestartDownloads, event => this.#restart(event))
    this.#context.answer(RemoveDownloads, event => this.#remove(event, event.ids))
    this.#context.answer(ClearHistory, async event => this.#remove(event, (await Download.finished()).map(({ id }) => id)))
  }

  /**
   * Changes each download's latest attempt, then the download's state to
   * its, and publishes a `DownloadChanged` for each. One whose attempt is in
   * a state the action doesn't apply to fails with `WRONG_STATE`, unchanged.
   *
   * @param {BaseEvent & { ids: string[] }} event the trigger
   * @param {string[]} states the states the action applies to
   * @param {(attempt: Attempt) => void} move changes the attempt, unsaved
   * @returns {Promise<DownloadsUpdated>}
   */
  async #change (event, states, move) {
    return this.#batch(event, event.ids, async download => {
      const attempt = await download.latestAttempt()
      if (!states.includes(attempt.state)) return WRONG_STATE_REASON
      move(attempt)
      await this.#saveWithState(download, attempt)
      return null
    })
  }

  /**
   * Tries each download again as a new attempt (UC18, UC19): through the
   * model's `retry`, or, for one on the reMarkable, which may be sent again,
   * a new attempt after its latest.
   *
   * @param {RestartDownloads} event
   * @returns {Promise<DownloadsUpdated>}
   */
  async #restart (event) {
    return this.#batch(event, event.ids, async download => {
      const latest = await download.latestAttempt()
      try {
        const attempt = latest.state === ON_YOUR_REMARKABLE
          ? await Attempt.begin({ download, number: latest.number + 1, now: this.#now })
          : await download.retry({ now: this.#now })
        await this.#saveWithState(download, attempt)
        return attempt.state === FAILED ? NO_ACCOUNT_REASON : null
      } catch (error) {
        // the model refuses: under way, or failed for a reason a new attempt can't help
        if (error instanceof DownloadStateError) return NOT_RETRYABLE_REASON
        throw error
      }
    })
  }

  /**
   * Destroys each download with its attempts, and publishes one
   * `DownloadsRemoved` with the ones it removed, if any.
   *
   * @param {BaseEvent} event the trigger
   * @param {string[]} ids
   * @returns {Promise<DownloadsUpdated>}
   */
  async #remove (event, ids) {
    const reply = await this.#batch(event, ids, async download => {
      try {
        await download.destroy()
        return null
      } catch (error) {
        // the model refuses: it is still under way
        if (error instanceof DownloadStateError) return UNFINISHED_REASON
        throw error
      }
    })
    if (reply.succeeded.length > 0) this.#broadcast(new DownloadsRemoved({ ids: reply.succeeded }, { sender: 'background' }))
    return reply
  }

  /**
   * Does each download in turn, never stopping at a failure (SH-5).
   *
   * @param {BaseEvent} event the trigger
   * @param {string[]} ids
   * @param {(download: Download) => Promise<string | null>} work resolves with a failure's reason, or null when done
   * @returns {Promise<DownloadsUpdated>}
   */
  async #batch (event, ids, work) {
    const failures = await ids.reduce(async (previous, id) => {
      const failed = await previous
      const download = await DownloadsAnswers.#find(id)
      const reason = download === null ? NOT_FOUND_REASON : await work(download)
      return reason === null ? failed : [...failed, new BatchFailure({ id, reason })]
    }, Promise.resolve([]))
    const succeeded = ids.filter(id => !failures.some(failure => failure.id === id))
    return this.#context.replyTo(event, DownloadsUpdated, { succeeded, failed: failures })
  }

  /**
   * Saves the attempt, then the download with its state, and publishes a
   * `DownloadChanged` with both.
   *
   * @param {Download} download
   * @param {Attempt} attempt its latest
   * @returns {Promise<void>}
   */
  async #saveWithState (download, attempt) {
    await attempt.save()
    download.state = attempt.state
    await download.save()
    this.#broadcast(new DownloadChanged({ download: download.toObject(), attempt: attempt.toObject() }, { sender: 'background' }))
  }

  /**
   * Stops the attempt where it is: its open step closes in that state, and a
   * cancelled one is finished.
   *
   * @param {Attempt} attempt
   * @param {string} state `paused` or `cancelled`
   */
  #stop (attempt, state) {
    const at = this.#now().toISOString()
    attempt.state = state
    attempt.steps = attempt.steps.map(step => (step.endedAt === null ? { ...step, state, endedAt: at } : step))
    if (state === CANCELLED) attempt.finishedAt = at
  }

  /**
   * Goes on from the stage it stopped in, as a step of its own (UC10, UC35):
   * sending when it stopped sending, reading otherwise.
   *
   * @param {Attempt} attempt paused or interrupted
   */
  #resume (attempt) {
    const at = this.#now().toISOString()
    const last = attempt.steps.at(-1)
    const stage = last?.stage ?? STAGES[0]
    const state = stateFor(stage)
    const closed = attempt.steps.map(step => (step.endedAt === null ? { ...step, state: attempt.state, endedAt: at } : step))
    attempt.state = state
    attempt.finishedAt = null
    attempt.steps = [...closed, { stage, state, startedAt: at, endedAt: null, detail: null, percent: last?.percent ?? null }]
  }

  /** @param {BaseEvent} event published once the reply is delivered: a script an answer plays starts then */
  #broadcast (event) {
    this.#context.play(new MockScript([new MockStep({ afterMs: 0, event })]))
  }

  /**
   * @param {string} id
   * @returns {Promise<Download | null>} the download; null when the vault has none with that id
   */
  static async #find (id) {
    try {
      return await Download.find(id)
    } catch (error) {
      // an id the vault doesn't know is the batch's NOT_FOUND, not an error
      if (error instanceof RecordNotFoundError) return null
      throw error
    }
  }
}
