/**
 * Base class of every error the pipeline library raises. The message is the
 * human-readable explanation; every other field passed in (the stage, the
 * reason…) is copied onto the error so callers and tests can inspect it.
 */
export class PipelineError extends Error {
  /**
   * @param {{ message: string } & Record<string, unknown>} details
   */
  constructor ({ message, ...details }) {
    super(message)
    Object.assign(this, details)
  }
}
// Set on the prototype rather than read from the constructor, so the names
// survive minification.
PipelineError.prototype.name = 'PipelineError'

/**
 * A stage's static block declares something wrong, or a stage uses what it
 * did not declare: no name, a failure reason that is not in capitals, two
 * stages of one pipeline with the same name, a failure for an undeclared
 * reason.
 */
export class DeclarationError extends PipelineError {}
DeclarationError.prototype.name = 'DeclarationError'

/**
 * Thrown by a stage's `run` to fail the job for one of the reasons the stage
 * declared. Built by `BaseStage#failure`, never directly.
 *
 * @example
 * throw this.failure('TOO_LARGE', { size: 12582912, limit: 10485760 })
 * // → StageFailure { stage: 'check', reason: 'TOO_LARGE', retryable: true, details: { size, limit } }
 */
export class StageFailure extends PipelineError {
  /**
   * @param {object} attributes
   * @param {string} attributes.stage the name of the stage that failed
   * @param {string} attributes.reason one of the reasons the stage declared
   * @param {boolean} attributes.retryable whether a retry may help
   * @param {Record<string, unknown>} attributes.details technical details for the log: codes and
   *   sizes, never a token, a link or a name (SE-5)
   */
  constructor ({ stage, reason, retryable, details }) {
    super({ message: `${stage}: failed, ${reason}`, stage, reason, retryable, details })
  }
}
StageFailure.prototype.name = 'StageFailure'

/**
 * A job was asked to pause, or to cancel, while it runs a stage that does
 * not allow it (sending, once started, always finishes: DL-16, DL-17).
 *
 * @example
 * pipeline.validateInterruption(new Pause(), 'running:send')
 * // → InterruptionRefusedError { stage: 'send' }
 */
export class InterruptionRefusedError extends PipelineError {
  /**
   * @param {object} attributes
   * @param {string} attributes.stage the name of the stage running
   * @param {string} attributes.status what the job was asked to become (`'paused'`)
   */
  constructor ({ stage, status }) {
    super({ message: `${stage}: a job cannot be ${status} while this stage runs`, stage })
  }
}
InterruptionRefusedError.prototype.name = 'InterruptionRefusedError'
