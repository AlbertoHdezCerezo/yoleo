import { StageDefinition } from './definition.js'
import { DeclarationError, StageFailure } from './errors.js'

/** @typedef {import('./interruption.js').Interruption} Interruption */

/** @type {WeakMap<Function, StageDefinition>} */
const definitions = new WeakMap()

/**
 * Progress within a stage: the fraction done, from 0 to 1, and, when the
 * stage counts something (bytes, pages), how many of how many.
 *
 * @typedef {object} StageProgress
 * @property {number} fraction from 0 to 1
 * @property {number} [done]
 * @property {number} [total]
 */

/**
 * The base class of every pipeline stage. A stage declares, in its
 * `static {}` block, its name, its visible label, the reasons it can fail
 * for and whether a job may be paused or cancelled while it runs; its `run`
 * does the work. A class's definition starts as a copy of its
 * parent's, so a subclass adds to it without changing the parent. See
 * docs/design/pipeline.md.
 *
 * @example
 * class CheckStage extends BaseStage {
 *   static {
 *     this.named('check')
 *     this.label('Checking the document')
 *     this.fails('UNSUPPORTED_FORMAT', { retryable: false })
 *     this.fails('TOO_LARGE', { retryable: true })
 *   }
 *
 *   async run ({ bytes, sizeLimit }) {
 *     if (bytes.size > sizeLimit) throw this.failure('TOO_LARGE', { size: bytes.size, limit: sizeLimit })
 *     return { format: 'pdf' }
 *   }
 * }
 */
export class BaseStage {
  /** @returns {StageDefinition} what this class declares, its parent's declarations included */
  static get definition () {
    if (!definitions.has(this)) {
      // BaseStage starts empty; every subclass from its parent's
      definitions.set(this, this === BaseStage ? new StageDefinition(this) : Object.getPrototypeOf(this).definition.copy(this))
    }
    return definitions.get(this)
  }

  /**
   * The stage's name, used in statuses and logs (`'fetch'`). Required, and
   * unique within a pipeline.
   *
   * @param {string} name
   */
  static named (name) {
    this.definition.declareName(name)
  }

  /**
   * What the UI shows while a job is in this stage, in plain, non-technical
   * words. A stage without a label is hidden: the UI keeps showing the last
   * visible label.
   *
   * @param {string} text
   */
  static label (text) {
    this.definition.declareLabel(text)
  }

  /**
   * A reason this stage can fail for, and whether a retry may help.
   *
   * @param {string} reason in capitals (`'SITE_UNREACHABLE'`)
   * @param {{ retryable: boolean }} options
   */
  static fails (reason, { retryable }) {
    this.definition.declareFailure(reason, { retryable })
  }

  /**
   * Lets a job be paused while this stage runs. The stage must then stop
   * promptly when its `signal` aborts, rejecting with `signal.reason`, and
   * continue when it runs again with `resuming: true`. Without it, the stage
   * finishes and the job pauses before the next one.
   */
  static pausable () {
    this.definition.declarePausable()
  }

  /**
   * Lets a job be cancelled while this stage runs. The stage must then stop
   * promptly when its `signal` aborts, rejecting with `signal.reason`.
   * Without it, the stage finishes and the job is cancelled before the next
   * one.
   */
  static cancellable () {
    this.definition.declareCancellable()
  }

  /**
   * The failure to throw from `run` to fail the job for one of the reasons
   * the stage declared.
   *
   * @param {string} reason one of the reasons the stage declared
   * @param {Record<string, unknown>} [details] technical details for the log: codes and sizes,
   *   never a token, a link or a name (SE-5)
   * @returns {StageFailure}
   * @throws {DeclarationError} when the stage did not declare the reason
   */
  failure (reason, details = {}) {
    const { definition } = this.constructor
    return new StageFailure({ stage: definition.name, reason, retryable: definition.retryable(reason), details })
  }

  /**
   * Does the stage's work. Every stage implements it.
   *
   * @param {Record<string, unknown>} context the job's input merged with what the earlier stages returned
   * @param {object} tools
   * @param {(progress: StageProgress) => void} tools.onProgress reports progress within the stage
   * @param {AbortSignal} tools.signal aborts with a `Pause` or a `Cancel`; only a stage that declared it
   *   allows one needs to listen
   * @param {boolean} tools.resuming whether the stage was paused in the middle and runs again to continue
   * @returns {Promise<Record<string, unknown> | void>} what to merge into the context for the next stage
   * @throws {StageFailure} built with {@link BaseStage#failure}, to fail the job for a declared reason
   * @throws {Interruption} `signal.reason`, when the stage stops because its signal aborted
   */
  async run (context, { onProgress, signal, resuming }) {
    throw new DeclarationError({ message: `${this.constructor.name} does not implement run`, stage: this.constructor.name })
  }
}
