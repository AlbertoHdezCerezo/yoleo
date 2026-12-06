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
   * A reason this stage can fail for, and whether a retry may help.
   *
   * @param {string} reason in capitals (`'SITE_UNREACHABLE'`)
   * @param {{ retryable: boolean }} options
   */
  fails (reason, { retryable }) {
    this.definition.declareFailure(reason, { retryable })
  }
})
