import { DownloadChanged } from '../../events/downloads/download_changed.js'
import { AttemptState } from '../../models/attempt_states.js'
import { MockScript, MockStep } from './mock_script.js'

const { READING, SENDING, ON_YOUR_REMARKABLE } = AttemptState

/** The pipeline's stages, in order. */
export const STAGES = Object.freeze(['fetch', 'parse', 'send'])
/** The stage an attempt sends in; it reads in the others. */
const SEND_STAGE = 'send'
/** How far a stage gets at each step of the script. */
const PERCENTS = Object.freeze([20, 40, 60, 80, 100])
const FULL = 100
/** How long between two steps, unless told otherwise. */
const DEFAULT_EVERY_MS = 700
/** The size a document is taken to have when its attempt knows none yet. */
const DEFAULT_TOTAL_BYTES = 4_800_000

/**
 * @param {string} stage
 * @returns {string} the state an attempt is in while in that stage: sending in `send`, reading in the others
 */
export const stateFor = stage => (stage === SEND_STAGE ? SENDING : READING)

/** @returns {Date} */
const systemClock = () => new Date()

/**
 * One download moving on, as the worker would move it, for a story with no
 * worker: from where its latest attempt is, each stage to 100 % in steps,
 * then on to the reMarkable. Each step is a `DownloadChanged` whose attempt
 * is the newest one, its state and percent in step with the download's
 * state. It changes nothing in the vault: it only plays what the pages
 * would hear.
 *
 * @example
 * // a story's parameters: a download reading, and its latest attempt, as the story's seed saved them, move on
 * setUp: (context) => context.play(new DownloadProgress({ download: download.toObject(), attempt: attempt.toObject() }).script)
 */
export class DownloadProgress {
  /** @type {object} */
  #download
  /** @type {object} */
  #attempt
  /** @type {number} */
  #everyMs
  /** @type {() => Date} */
  #now

  /**
   * @param {object} options
   * @param {object} options.download the Download's `toObject()`
   * @param {object} options.attempt its latest Attempt's `toObject()`, queued, reading or sending
   * @param {number} [options.everyMs] how long between two steps
   * @param {() => Date} [options.now] the clock, replaceable in specs
   */
  constructor ({ download, attempt, everyMs = DEFAULT_EVERY_MS, now = systemClock }) {
    this.#download = download
    this.#attempt = attempt
    this.#everyMs = everyMs
    this.#now = now
  }

  /** @returns {MockScript} a step every `everyMs`: the stages to 100 %, then on the reMarkable */
  get script () {
    const start = this.#now().getTime()
    const attempts = this.#moves().reduce((done, move, index) => {
      const at = new Date(start + (index + 1) * this.#everyMs).toISOString()
      return [...done, move(done.at(-1) ?? this.#attempt, at)]
    }, [])
    return new MockScript(attempts.map(attempt => new MockStep({
      afterMs: this.#everyMs,
      event: new DownloadChanged({ download: { ...this.#download, state: attempt.state }, attempt }, { sender: 'background' })
    })))
  }

  /**
   * @returns {Array<(attempt: object, at: string) => object>} what each step does to the attempt: the percents left
   *   in the stage it is in, those of every stage after it, then the arrival
   */
  #moves () {
    const open = this.#attempt.steps.at(-1)
    const from = open?.endedAt === null ? open : null
    const stages = STAGES.slice(Math.max(0, STAGES.indexOf(from?.stage)))
    const percents = stages.flatMap(stage => PERCENTS
      .filter(percent => stage !== from?.stage || percent > (from.percent ?? 0))
      .map(percent => (attempt, at) => DownloadProgress.#reached(attempt, { stage, percent, at })))
    return [...percents, (attempt, at) => DownloadProgress.#arrived(attempt, at)]
  }

  /**
   * @param {object} attempt
   * @param {{ stage: string, percent: number, at: string }} step
   * @returns {object} the attempt with the stage at that percent: its step, opened when it is a new stage
   */
  static #reached (attempt, { stage, percent, at }) {
    const state = stateFor(stage)
    const last = attempt.steps.at(-1)
    const steps = last?.stage === stage && last.endedAt === null
      ? [...attempt.steps.slice(0, -1), { ...last, percent }]
      : [...DownloadProgress.#closed(attempt.steps, at), { stage, state, startedAt: at, endedAt: null, detail: null, percent }]
    const total = attempt.progress?.total ?? attempt.sizeBytes ?? DEFAULT_TOTAL_BYTES
    return { ...attempt, state, steps, progress: { done: Math.round(total * percent / FULL), total } }
  }

  /**
   * @param {object} attempt
   * @param {string} at
   * @returns {object} the attempt on the reMarkable: its last step closed, finished, with a document
   */
  static #arrived (attempt, at) {
    return {
      ...attempt,
      state: ON_YOUR_REMARKABLE,
      steps: DownloadProgress.#closed(attempt.steps, at),
      finishedAt: at,
      documentId: attempt.documentId ?? `${attempt.id}-document-fixture`
    }
  }

  /**
   * @param {object[]} steps
   * @param {string} at
   * @returns {object[]} the steps with the open one closed, done
   */
  static #closed (steps, at) {
    return steps.map(step => (step.endedAt === null ? { ...step, endedAt: at, percent: FULL } : step))
  }
}
