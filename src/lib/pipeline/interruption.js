import { PipelineError } from './errors.js'
import { Outcome } from './outcome.js'

/** @typedef {import('./definition.js').StageDefinition} StageDefinition */

export const PAUSED = 'paused'
export const CANCELLED = 'cancelled'

/**
 * Why a job's run stops before it ends: what its `signal` aborts with, and
 * what a stage that stops for it rejects with. A `Pause` or a `Cancel`; each
 * knows the status it leaves the job in (`status`), whether a stage allows
 * it (`allowedIn`) and the outcome it ends the run with (`outcome`). See
 * docs/design/pipeline.md.
 *
 * @example
 * const controller = new AbortController()
 * const running = pipeline.run(job, { logger, onChange, signal: controller.signal })
 * controller.abort(new Pause())
 * (await running).status // 'paused'
 */
export class Interruption extends PipelineError {}
Interruption.prototype.name = 'Interruption'

/** The job stops, keeping where it was, and can be resumed later. */
export class Pause extends Interruption {
  constructor () {
    super({ message: 'the job was paused' })
  }

  /** @returns {string} the status a paused job has */
  get status () {
    return PAUSED
  }

  /**
   * @param {StageDefinition} definition
   * @returns {boolean} whether a job may be paused while the stage runs
   */
  allowedIn (definition) {
    return definition.pausable
  }

  /**
   * @param {object} where
   * @param {string} where.stage the stage to resume in
   * @param {boolean} where.midStage whether it stopped in the middle of that stage
   * @param {Record<string, unknown>} where.context what the stages before it handed on
   * @returns {Outcome}
   */
  outcome ({ stage, midStage, context }) {
    return new Outcome({ status: PAUSED, failure: null, output: context, resumeFrom: stage, resumeMidStage: midStage })
  }
}
Pause.prototype.name = 'Pause'

/** The job stops for good. */
export class Cancel extends Interruption {
  constructor () {
    super({ message: 'the job was cancelled' })
  }

  /** @returns {string} the status a cancelled job has */
  get status () {
    return CANCELLED
  }

  /**
   * @param {StageDefinition} definition
   * @returns {boolean} whether a job may be cancelled while the stage runs
   */
  allowedIn (definition) {
    return definition.cancellable
  }

  /** @returns {Outcome} */
  outcome () {
    return new Outcome({ status: CANCELLED, failure: null, output: null })
  }
}
Cancel.prototype.name = 'Cancel'
