import { duplicatesIn } from '../declarations/index.js'
import { InterruptionRefusedError } from './errors.js'
import { CANCELLED, Interruption, PAUSED } from './interruption.js'
import { JobFailure } from './job_failure.js'
import { JobProgress } from './job_progress.js'
import { Outcome } from './outcome.js'
import { RETRY_DELAYS_MS, wait as waitFor } from './retries.js'
import { StatusChange } from './status_change.js'

/** @typedef {typeof import('./base_stage.js').BaseStage} StageClass */
/** @typedef {import('./base_stage.js').StageProgress} StageProgress */
/** @typedef {import('./definition.js').StageDefinition} StageDefinition */
/** @typedef {import('../logging/logger.js').Logger} Logger */

const RUNNING = 'running'
const RETRYING = 'retrying'
const SUCCEEDED = 'succeeded'
const FAILED = 'failed'

// Progress is logged at most once per step of this fraction of a stage.
const PROGRESS_LOG_STEP = 0.1
const MILLISECONDS_PER_SECOND = 1000

/**
 * A job to run: its id, and the input the first stage receives.
 *
 * @typedef {object} Job
 * @property {string} id
 * @property {Record<string, unknown>} input
 */

/**
 * Runs a job through a list of stages, one after the other. The job has one
 * status at a time; every change is reported to `onChange`, which is awaited
 * so the caller stores it before the next stage runs, and logged. A stage
 * that fails for a transient reason is retried on its own, after a delay,
 * up to once per delay in RETRY_DELAYS_MS. The job
 * ends as succeeded, or failed with a reason, or stops early when its signal
 * aborts with a `Pause` or a `Cancel`. It knows nothing about
 * downloads: the download stages are written on top of it. See
 * docs/design/pipeline.md.
 *
 * @example
 * const pipeline = new Pipeline({ stages: [FetchStage, CheckStage, SendStage] })
 * const outcome = await pipeline.run(
 *   { id: 'attempt-1', input: { link } },
 *   { logger, onChange: async (change) => save(change), onProgress: (progress) => publish(progress) }
 * )
 * outcome.status // 'succeeded' | 'failed' | 'paused' | 'cancelled'
 */
export class Pipeline {
  /** @type {StageClass[]} */
  #stages
  /** @type {() => Date} */
  #now
  /** @type {(ms: number, signal: AbortSignal) => Promise<void>} */
  #wait

  /**
   * @param {object} options
   * @param {StageClass[]} options.stages the stage classes, in the order they run
   * @param {() => Date} [options.now] the clock, replaceable in tests
   * @param {(ms: number, signal: AbortSignal) => Promise<void>} [options.wait] waits before a retry, and
   *   ends at once, rejected with `signal.reason`, when the signal aborts; replaceable in tests
   * @throws {import('../declarations/index.js').DeclarationError} when a stage's definition breaks a rule, or two stages share a name
   */
  constructor ({ stages, now = () => new Date(), wait = waitFor }) {
    this.#stages = stages
    this.#now = now
    this.#wait = wait

    this.#stagesMustBeValid()
    this.#stageNamesMustBeUnique()
  }

  /**
   * Every status a job can have, in order: running and retrying in each
   * stage, then succeeded, failed, paused and cancelled. A model declares its
   * status attribute with `in: pipeline.statuses`.
   *
   * @returns {string[]}
   */
  get statuses () {
    const stageStatuses = this.#stages.flatMap(({ definition: { name } }) => [runningStatus(name), retryingStatus(name)])
    return [...stageStatuses, SUCCEEDED, FAILED, PAUSED, CANCELLED]
  }

  /**
   * Runs the job through every stage, in order. Each stage receives the job's
   * input merged with what the earlier stages returned. A stage that fails
   * ends the job: no later stage runs. One that fails for a transient reason
   * is first retried on its own: the job becomes `retrying:<stage>`, waits,
   * and the stage runs again from its start with the same context, up to
   * once per delay in RETRY_DELAYS_MS. Each stage gets its own retries.
   *
   * When `signal` aborts with a `Pause` or a `Cancel`, a stage that allows it
   * stops, at once also while the job waits to retry it; one that does not
   * finishes, and the job stops before the next stage. A paused run says
   * where to resume: run the job again with `from` and `resuming` from its
   * outcome, and its context as the input.
   *
   * @param {Job} job
   * @param {object} options
   * @param {Logger} options.logger the job's own logger
   * @param {(change: StatusChange) => Promise<void> | void} options.onChange called with every status
   *   change, and awaited before the job goes on
   * @param {(progress: JobProgress) => Promise<void> | void} [options.onProgress] called with the
   *   stages' progress; not awaited
   * @param {AbortSignal} [options.signal] aborts the run with a `Pause` or a `Cancel`
   * @param {string | null} [options.from] the name of the stage to start at; null for the first
   * @param {boolean} [options.resuming] whether that stage was paused in the middle, so it continues
   * @returns {Promise<Outcome>} never rejected for a stage's failure
   * @throws {unknown} what `onChange` throws: the stored state can no longer be trusted
   */
  async run (job, { logger, onChange, onProgress = () => {}, signal = new AbortController().signal, from = null, resuming = false }) {
    return new JobRun({ job, stages: this.#stages, logger, onChange, onProgress, signal, from, resuming, now: this.#now, wait: this.#wait }).perform()
  }

  /**
   * Validates that a job with this status may be paused, or cancelled: only
   * a stage that does not allow it refuses, while it runs or waits to be
   * retried (once sending starts, it finishes: DL-16, DL-17).
   *
   * @param {Interruption} interruption a `Pause` or a `Cancel`
   * @param {string | null} status the job's last status (`'running:send'`, `'retrying:send'`)
   * @throws {InterruptionRefusedError} naming the stage, when it runs or waits to be retried and does
   *   not allow the interruption
   */
  validateInterruption (interruption, status) {
    const Stage = this.#stages.find(({ definition: { name } }) => [runningStatus(name), retryingStatus(name)].includes(status))
    if (Stage === undefined || interruption.allowedIn(Stage.definition)) return

    throw new InterruptionRefusedError({ stage: Stage.definition.name, status: interruption.status })
  }

  #stagesMustBeValid () {
    this.#stages.forEach(stage => stage.definition.validate())
  }

  #stageNamesMustBeUnique () {
    duplicatesIn(this.#stages.map(stage => stage.definition.name)).forEach(name => {
      const second = this.#stages.findLast(stage => stage.definition.name === name)
      second.definition.raiseDslDeclarationErrorWith(`another stage of the pipeline is named "${name}" too`)
    })
  }
}

/**
 * One job going through the stages: its context, its last visible label,
 * the progress logged so far in the current stage, the signal that may
 * stop it, and how it waits before retrying a stage.
 */
class JobRun {
  /** @type {Job} */
  #job
  /** @type {StageClass[]} */
  #stages
  /** @type {Logger} */
  #logger
  /** @type {(change: StatusChange) => Promise<void> | void} */
  #onChange
  /** @type {(progress: JobProgress) => Promise<void> | void} */
  #onProgress
  /** @type {AbortSignal} */
  #signal
  /** @type {string | null} */
  #from
  /** @type {boolean} */
  #resuming
  /** @type {() => Date} */
  #now
  /** @type {(ms: number, signal: AbortSignal) => Promise<void>} */
  #wait
  /** @type {Record<string, unknown>} */
  #context
  /** @type {string | null} */
  #label = null
  /** @type {number} the last step of PROGRESS_LOG_STEP logged in the current stage */
  #loggedProgressStep = 0

  /**
   * @param {object} options
   * @param {Job} options.job
   * @param {StageClass[]} options.stages
   * @param {Logger} options.logger
   * @param {(change: StatusChange) => Promise<void> | void} options.onChange
   * @param {(progress: JobProgress) => Promise<void> | void} options.onProgress
   * @param {AbortSignal} options.signal
   * @param {string | null} options.from
   * @param {boolean} options.resuming
   * @param {() => Date} options.now
   * @param {(ms: number, signal: AbortSignal) => Promise<void>} options.wait
   */
  constructor ({ job, stages, logger, onChange, onProgress, signal, from, resuming, now, wait }) {
    this.#job = job
    this.#stages = stages
    this.#logger = logger
    this.#onChange = onChange
    this.#onProgress = onProgress
    this.#signal = signal
    this.#from = from
    this.#resuming = resuming
    this.#now = now
    this.#wait = wait
    this.#context = { ...job.input }
  }

  /** @returns {Promise<Outcome>} */
  async perform () {
    const startedAt = this.#now()

    // A loop rather than an array method: each stage awaits the previous one, and a failure stops the rest.
    for (const [position, Stage] of this.#remainingStages().entries()) {
      const resuming = position === 0 && this.#resuming
      // Also when the stage before did not allow the interruption, and finished.
      if (this.#signal.aborted) return this.#interrupt(this.#signal.reason, { stage: Stage.definition.name, midStage: resuming })

      const ending = await this.#runStage(Stage, { resuming })
      if (ending) return ending
    }

    this.#logger.info(`${SUCCEEDED} in ${secondsSince(startedAt, this.#now())} s`)
    await this.#changeStatus(SUCCEEDED)
    return new Outcome({ status: SUCCEEDED, failure: null, output: this.#context })
  }

  /** @returns {StageClass[]} the stages from the one to start at */
  #remainingStages () {
    if (this.#from === null) return this.#stages
    return this.#stages.slice(this.#stages.findIndex(stage => stage.definition.name === this.#from))
  }

  /**
   * Runs the stage; when it fails for a transient reason, retries it (see
   * #retry), recursively, until it returns, stops or has no retry left.
   *
   * @param {StageClass} Stage
   * @param {object} options
   * @param {boolean} options.resuming whether the stage continues where it was paused
   * @param {number} [options.retry] which automatic retry this run is, from 1; 0 for the first run
   * @returns {Promise<Outcome | null>} how the job ended when the stage failed or stopped; null when it returned
   */
  async #runStage (Stage, { resuming, retry = 0 }) {
    const { name, label } = Stage.definition
    this.#label = label ?? this.#label
    this.#loggedProgressStep = 0
    const logContext = retry === 0 ? { stage: name } : { stage: name, retry }

    await this.#changeStatus(runningStatus(name), { retry })
    this.#logger.info(`${name}: started${retry === 0 ? '' : ` (retry ${retry} of ${RETRY_DELAYS_MS.length})`}`, logContext)
    const startedAt = this.#now()

    try {
      const result = await new Stage().run(this.#context, {
        jobId: this.#job.id,
        onProgress: (progress) => this.#reportProgress(name, progress),
        signal: this.#signal,
        resuming
      })
      this.#context = { ...this.#context, ...result }
      this.#logger.info(`${name}: done in ${secondsSince(startedAt, this.#now())} s`, logContext)
      return null
    } catch (error) {
      if (error instanceof Interruption) return this.#interrupt(error, { stage: name, midStage: true })

      const failure = JobFailure.fromError(name, error, retry)
      if (failure.transient && retry < RETRY_DELAYS_MS.length) return this.#retry(Stage, failure)
      return this.#fail(failure)
    }
  }

  /**
   * Retries the stage after a transient failure: the job becomes
   * `retrying:<stage>`, keeping its lane's slot, waits the retry's delay,
   * then runs the stage again from its start with the same context. An
   * interruption the stage allows ends the wait at once and stops the job,
   * to resume at the stage's start; one the stage does not allow waits for
   * it to finish, as when it first ran.
   *
   * @param {StageClass} Stage
   * @param {JobFailure} failure the transient failure, after `failure.retries` retries
   * @returns {Promise<Outcome | null>}
   */
  async #retry (Stage, { stage, reason, retries, details }) {
    const retry = retries + 1
    const delay = RETRY_DELAYS_MS[retries]
    this.#logger.warn(
      `${stage}: ${FAILED}, ${reason} (transient); retry ${retry} of ${RETRY_DELAYS_MS.length} in ${delay / MILLISECONDS_PER_SECOND} s ${JSON.stringify(details)}`,
      { stage, reason, retry }
    )
    await this.#changeStatus(retryingStatus(stage), { retry })

    try {
      await this.#waitToRetry(delay, Stage.definition)
    } catch (error) {
      if (error instanceof Interruption) return this.#interrupt(error, { stage, midStage: false })
      throw error
    }
    return this.#runStage(Stage, { resuming: false, retry })
  }

  /**
   * Waits before a retry of the stage, with a signal that aborts only with
   * an interruption the stage allows, so that one ends the wait at once.
   *
   * @param {number} ms
   * @param {StageDefinition} definition the stage to retry
   * @returns {Promise<void>}
   * @throws {Interruption} the signal's reason, when it aborted with an interruption the stage allows
   */
  async #waitToRetry (ms, definition) {
    const allowed = new AbortController()
    const abortIfAllowed = () => {
      if (this.#signal.reason.allowedIn(definition)) allowed.abort(this.#signal.reason)
    }
    if (this.#signal.aborted) abortIfAllowed()
    else this.#signal.addEventListener('abort', abortIfAllowed, { once: true })

    try {
      await this.#wait(ms, allowed.signal)
      // An interruption that arrives as the wait ends, or a wait that ignores its signal, still stops the job here.
      allowed.signal.throwIfAborted()
    } finally {
      this.#signal.removeEventListener('abort', abortIfAllowed)
    }
  }

  /**
   * @param {Interruption} interruption
   * @param {object} where
   * @param {string} where.stage the stage it stopped in, or before
   * @param {boolean} where.midStage whether that stage had started
   * @returns {Promise<Outcome>}
   */
  async #interrupt (interruption, { stage, midStage }) {
    const { status } = interruption
    this.#logger.info(`${stage}: ${status}${midStage ? '' : ' before it started'}`, { stage })
    await this.#changeStatus(status)
    return interruption.outcome({ stage, midStage, context: this.#context })
  }

  /**
   * @param {JobFailure} failure
   * @returns {Promise<Outcome>}
   */
  async #fail (failure) {
    const { stage, reason, retryable, retries, details } = failure
    this.#logger.error(
      `${stage}: ${FAILED}, ${reason} (${retryable ? 'retryable' : 'not retryable'}) after ${retries} retries ${JSON.stringify(details)}`,
      { stage, reason, retries }
    )
    await this.#changeStatus(FAILED, { failure })
    return new Outcome({ status: FAILED, failure, output: null })
  }

  /**
   * @param {string} status
   * @param {object} [options]
   * @param {number} [options.retry] which automatic retry of the stage the job waits for or runs; 0 for none
   * @param {JobFailure | null} [options.failure] why the job failed, once it has
   */
  async #changeStatus (status, { retry = 0, failure = null } = {}) {
    try {
      await this.#onChange(new StatusChange({ jobId: this.#job.id, status, label: this.#label, at: this.#now().toISOString(), retry, failure }))
    } catch (error) {
      this.#logger.error(`the status change to ${status} could not be stored (${error.name})`)
      throw error
    }
  }

  /**
   * @param {string} stage
   * @param {StageProgress} progress
   */
  #reportProgress (stage, { fraction, done, total }) {
    const progress = new JobProgress({ jobId: this.#job.id, stage, fraction, done, total })
    this.#logProgress(progress)
    // Not awaited, so a slow listener never holds the stage up; #publishProgress never rejects.
    this.#publishProgress(progress)
  }

  /** @param {JobProgress} progress */
  #logProgress ({ stage, fraction, done, total }) {
    const step = Math.floor(fraction / PROGRESS_LOG_STEP)
    if (step <= this.#loggedProgressStep) return

    this.#loggedProgressStep = step
    const counts = done === undefined ? '' : ` (${done} of ${total})`
    this.#logger.debug(`${stage}: progress ${fraction}${counts}`, { stage })
  }

  /** @param {JobProgress} progress */
  async #publishProgress (progress) {
    try {
      await this.#onProgress(progress)
    } catch (error) {
      // Progress is shown, not stored: a listener that fails must not fail the job.
      this.#logger.warn(`${progress.stage}: progress could not be reported (${error.name})`, { stage: progress.stage })
    }
  }
}

/**
 * @param {string} stage
 * @returns {string}
 */
function runningStatus (stage) {
  return `${RUNNING}:${stage}`
}

/**
 * @param {string} stage
 * @returns {string}
 */
function retryingStatus (stage) {
  return `${RETRYING}:${stage}`
}

/**
 * @param {Date} start
 * @param {Date} end
 * @returns {string} the seconds between them, to a tenth
 */
function secondsSince (start, end) {
  return ((end - start) / MILLISECONDS_PER_SECOND).toFixed(1)
}
