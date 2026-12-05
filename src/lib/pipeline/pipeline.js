import { INTERNAL_REASON } from './definition.js'
import { DeclarationError, StageFailure } from './errors.js'

/** @typedef {import('./base_stage.js').BaseStage} BaseStage */
/** @typedef {typeof import('./base_stage.js').BaseStage} StageClass */
/** @typedef {import('./base_stage.js').StageProgress} StageProgress */
/** @typedef {import('../logging/logger.js').Logger} Logger */

const RUNNING = 'running'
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
 * Why a job failed: the stage, the reason (one the stage declared, or
 * `'INTERNAL'`), whether a retry may help and technical details for the log.
 *
 * @typedef {object} JobFailure
 * @property {string} stage
 * @property {string} reason
 * @property {boolean} retryable
 * @property {Record<string, unknown>} details
 */

/**
 * A status change, given to `onChange`: the job's new status, the last
 * visible label, when it changed (ISO time) and, once failed, why.
 *
 * @typedef {object} StatusChange
 * @property {string} jobId
 * @property {string} status `running:<stage>`, `succeeded` or `failed`
 * @property {string | null} label
 * @property {string} at
 * @property {JobFailure | null} failure
 */

/**
 * Progress within a stage, given to `onProgress`, with the job and the stage.
 *
 * @typedef {StageProgress & { jobId: string, stage: string }} JobProgress
 */

/**
 * How a job ended: succeeded, with the final context as its output, or
 * failed, with why.
 *
 * @typedef {object} Outcome
 * @property {'succeeded' | 'failed'} status
 * @property {JobFailure | null} failure
 * @property {Record<string, unknown> | null} output
 */

/**
 * Runs a job through a list of stages, one after the other. The job has one
 * status at a time; every change is reported to `onChange`, which is awaited
 * so the caller stores it before the next stage runs, and logged. The job
 * ends as succeeded, or failed with a reason. It knows nothing about
 * downloads: the download stages are written on top of it. See
 * docs/design/pipeline.md.
 *
 * @example
 * const pipeline = new Pipeline({ stages: [FetchStage, CheckStage, SendStage] })
 * const outcome = await pipeline.run(
 *   { id: 'attempt-1', input: { link } },
 *   { logger, onChange: async (change) => save(change), onProgress: (progress) => publish(progress) }
 * )
 * outcome.status // 'succeeded' | 'failed'
 */
export class Pipeline {
  /** @type {StageClass[]} */
  #stages
  /** @type {() => Date} */
  #now

  /**
   * @param {object} options
   * @param {StageClass[]} options.stages the stage classes, in the order they run
   * @param {() => Date} [options.now] the clock, replaceable in tests
   * @throws {DeclarationError} when a stage's definition breaks a rule, or two stages share a name
   */
  constructor ({ stages, now = () => new Date() }) {
    this.#stages = stages
    this.#now = now

    this.#stagesMustBeValid()
    this.#stageNamesMustBeUnique()
  }

  /**
   * Every status a job can have, in order: running in each stage, then
   * succeeded and failed. A model declares its status attribute with
   * `in: pipeline.statuses`.
   *
   * @returns {string[]}
   */
  get statuses () {
    return [...this.#stages.map(stage => runningStatus(stage.definition.name)), SUCCEEDED, FAILED]
  }

  /**
   * Runs the job through every stage, in order. Each stage receives the job's
   * input merged with what the earlier stages returned. A stage that fails
   * ends the job: no later stage runs.
   *
   * @param {Job} job
   * @param {object} options
   * @param {Logger} options.logger the job's own logger
   * @param {(change: StatusChange) => Promise<void> | void} options.onChange called with every status
   *   change, and awaited before the job goes on
   * @param {(progress: JobProgress) => Promise<void> | void} [options.onProgress] called with the
   *   stages' progress; not awaited
   * @returns {Promise<Outcome>} never rejected for a stage's failure
   * @throws {unknown} what `onChange` throws: the stored state can no longer be trusted
   */
  async run (job, { logger, onChange, onProgress = () => {} }) {
    return new JobRun({ job, stages: this.#stages, logger, onChange, onProgress, now: this.#now }).perform()
  }

  #stagesMustBeValid () {
    this.#stages.forEach(stage => stage.definition.validate())
  }

  #stageNamesMustBeUnique () {
    const names = this.#stages.map(stage => stage.definition.name)
    names
      .filter((name, index) => names.indexOf(name) !== index)
      .forEach(name => {
        throw new DeclarationError({ message: `two stages of the pipeline are named "${name}"`, stage: name })
      })
  }
}

/**
 * One job going through the stages: its context, its last visible label and
 * the progress logged so far in the current stage.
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
  /** @type {() => Date} */
  #now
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
   * @param {() => Date} options.now
   */
  constructor ({ job, stages, logger, onChange, onProgress, now }) {
    this.#job = job
    this.#stages = stages
    this.#logger = logger
    this.#onChange = onChange
    this.#onProgress = onProgress
    this.#now = now
    this.#context = { ...job.input }
  }

  /** @returns {Promise<Outcome>} */
  async perform () {
    const startedAt = this.#now()

    // A loop rather than an array method: each stage awaits the previous one, and a failure stops the rest.
    for (const Stage of this.#stages) {
      const failure = await this.#runStage(Stage)
      if (failure) return this.#fail(failure)
    }

    this.#logger.info(`${SUCCEEDED} in ${secondsSince(startedAt, this.#now())} s`)
    await this.#changeStatus(SUCCEEDED, null)
    return { status: SUCCEEDED, failure: null, output: this.#context }
  }

  /**
   * @param {StageClass} Stage
   * @returns {Promise<JobFailure | null>} why the stage failed, or null when it returned
   */
  async #runStage (Stage) {
    const { name, label } = Stage.definition
    this.#label = label ?? this.#label
    this.#loggedProgressStep = 0

    await this.#changeStatus(runningStatus(name), null)
    this.#logger.info(`${name}: started`, { stage: name })
    const startedAt = this.#now()

    try {
      const result = await new Stage().run(this.#context, {
        onProgress: (progress) => this.#reportProgress(name, progress)
      })
      this.#context = { ...this.#context, ...result }
      this.#logger.info(`${name}: done in ${secondsSince(startedAt, this.#now())} s`, { stage: name })
      return null
    } catch (error) {
      return failureFrom(name, error)
    }
  }

  /**
   * @param {JobFailure} failure
   * @returns {Promise<Outcome>}
   */
  async #fail (failure) {
    const { stage, reason, retryable, details } = failure
    this.#logger.error(
      `${stage}: ${FAILED}, ${reason} (${retryable ? 'retryable' : 'not retryable'}) ${JSON.stringify(details)}`,
      { stage, reason }
    )
    await this.#changeStatus(FAILED, failure)
    return { status: FAILED, failure, output: null }
  }

  /**
   * @param {string} status
   * @param {JobFailure | null} failure
   */
  async #changeStatus (status, failure) {
    try {
      await this.#onChange({ jobId: this.#job.id, status, label: this.#label, at: this.#now().toISOString(), failure })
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
    this.#logProgress(stage, { fraction, done, total })
    // Not awaited, so a slow listener never holds the stage up; #publishProgress never rejects.
    this.#publishProgress({ jobId: this.#job.id, stage, fraction, done, total })
  }

  /**
   * @param {string} stage
   * @param {StageProgress} progress
   */
  #logProgress (stage, { fraction, done, total }) {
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
 * @param {string} stage the stage that threw
 * @param {unknown} error what it threw
 * @returns {JobFailure} the declared failure, or `'INTERNAL'` for anything else, with only the
 *   error's kind: its message may hold a link or a name (SE-5)
 */
function failureFrom (stage, error) {
  if (error instanceof StageFailure) {
    return { stage, reason: error.reason, retryable: error.retryable, details: error.details }
  }
  return { stage, reason: INTERNAL_REASON, retryable: false, details: { error: error?.name ?? typeof error } }
}

/**
 * @param {Date} start
 * @param {Date} end
 * @returns {string} the seconds between them, to a tenth
 */
function secondsSince (start, end) {
  return ((end - start) / MILLISECONDS_PER_SECOND).toFixed(1)
}
