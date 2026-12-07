import { extend } from '../declarations/index.js'
import { StageFailure } from './errors.js'
import { StageDefinitionDsl } from './mixins/stage_definition_dsl.js'

/** @typedef {import('./interruption.js').Interruption} Interruption */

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
 * `static {}` block (with the DSL in StageDefinitionDsl), its name, its
 * visible label, the reasons it can fail for (and which of them pass within
 * seconds, so the pipeline retries them on its own) and whether a job may be paused
 * or cancelled while it runs; its `run` does the work. A
 * class's definition starts as a copy of its parent's, so a subclass adds to
 * it without changing the parent. See docs/design/pipeline.md.
 *
 * @example
 * class CheckStage extends BaseStage {
 *   static {
 *     this.named('check')
 *     this.label('Checking the document')
 *     this.fails('UNSUPPORTED_FORMAT', { retryable: false })
 *     this.fails('TOO_LARGE', { retryable: true })
 *     this.fails('STORAGE_BUSY', { retryable: true, transient: true })
 *   }
 *
 *   async run ({ bytes, sizeLimit }) {
 *     if (bytes.size > sizeLimit) throw this.failure('TOO_LARGE', { size: bytes.size, limit: sizeLimit })
 *     return { format: 'pdf' }
 *   }
 * }
 */
export class BaseStage {
  static {
    extend(this, StageDefinitionDsl)
  }

  /**
   * The failure to throw from `run` to fail the job for one of the reasons
   * the stage declared.
   *
   * @param {string} reason one of the reasons the stage declared
   * @param {Record<string, unknown>} [details] technical details for the log: codes and sizes,
   *   never a token, a link or a name (SE-5)
   * @returns {StageFailure}
   * @throws {import('../declarations/index.js').DeclarationError} when the stage did not declare the reason
   */
  failure (reason, details = {}) {
    const { definition } = this.constructor
    return new StageFailure({
      stage: definition.name,
      reason,
      retryable: definition.retryable(reason),
      transient: definition.transient(reason),
      details
    })
  }

  /**
   * Does the stage's work. Every stage implements it.
   *
   * @param {Record<string, unknown>} context the job's input merged with what the earlier stages returned
   * @param {object} tools
   * @param {string} tools.jobId the id of the job the stage runs for, the same in every stage and run of it
   * @param {(progress: StageProgress) => void} tools.onProgress reports progress within the stage
   * @param {AbortSignal} tools.signal aborts with a `Pause` or a `Cancel`; only a stage that declared it
   *   allows one needs to listen
   * @param {boolean} tools.resuming whether the stage was paused in the middle and runs again to continue
   * @returns {Promise<Record<string, unknown> | void>} what to merge into the context for the next stage
   * @throws {StageFailure} built with {@link BaseStage#failure}, to fail the job for a declared reason
   * @throws {Interruption} `signal.reason`, when the stage stops because its signal aborted
   */
  async run (context, { jobId, onProgress, signal, resuming }) {
    this.constructor.definition.raiseDslDeclarationErrorWith('does not implement run')
  }
}
