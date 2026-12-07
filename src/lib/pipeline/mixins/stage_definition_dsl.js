import { definitionDsl } from '../../declarations/index.js'
import { StageDefinition } from '../definition.js'

/**
 * The DSL, as a mixin of static members for a stage class: the declarations
 * a stage makes in its `static {}` block, each written into the class's
 * definition (`this.definition`). BaseStage extends itself with it.
 *
 * @example
 * class CheckStage extends BaseStage {
 *   static {
 *     this.named('check')
 *     this.label('Checking the document')
 *     this.fails('TOO_LARGE', { retryable: true })
 *     this.fails('SITE_UNREACHABLE', { retryable: true, transient: true })
 *   }
 * }
 */
export const StageDefinitionDsl = definitionDsl(StageDefinition, {
  /**
   * The stage's name, used in statuses and logs (`'fetch'`). Required, and
   * unique within a pipeline.
   *
   * @param {string} name
   */
  named (name) {
    this.definition.declareName(name)
  },

  /**
   * What the UI shows while a job is in this stage, in plain, non-technical
   * words. A stage without a label is hidden: the UI keeps showing the last
   * visible label.
   *
   * @param {string} text
   */
  label (text) {
    this.definition.declareLabel(text)
  },

  /**
   * A reason this stage can fail for, whether a retry may help and whether
   * the failure may pass within seconds (the connection dropped, the site
   * did not answer), so the pipeline retries the stage on its own before
   * the job fails. A transient reason must be retryable.
   *
   * @param {string} reason in capitals (`'SITE_UNREACHABLE'`)
   * @param {object} options
   * @param {boolean} options.retryable whether a retry may help
   * @param {boolean} [options.transient] whether the pipeline retries it on its own
   */
  fails (reason, { retryable, transient = false }) {
    this.definition.declareFailure(reason, { retryable, transient })
  },

  /**
   * Lets a job be paused while this stage runs. The stage must then stop
   * promptly when its `signal` aborts, rejecting with `signal.reason`, and
   * continue when it runs again with `resuming: true`. Without it, the stage
   * finishes and the job pauses before the next one.
   */
  pausable () {
    this.definition.declarePausable()
  },

  /**
   * Lets a job be cancelled while this stage runs. The stage must then stop
   * promptly when its `signal` aborts, rejecting with `signal.reason`.
   * Without it, the stage finishes and the job is cancelled before the next
   * one.
   */
  cancellable () {
    this.definition.declareCancellable()
  }
})
