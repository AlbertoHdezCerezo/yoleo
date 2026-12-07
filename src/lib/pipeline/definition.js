import { BaseDefinition } from '../declarations/index.js'

/**
 * The reason the pipeline gives a job that a stage failed without one of its
 * declared reasons (a bug, an unexpected exception): YoLeo's own error, never
 * retryable. No stage may declare it.
 */
export const INTERNAL_REASON = 'INTERNAL'

// A failure reason is a code in capitals, words joined by underscores.
const FAILURE_REASON_FORMAT = /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/

/**
 * A reason a stage declared it can fail for: whether a retry may help, and
 * whether the failure may pass within seconds, so the pipeline retries the
 * stage on its own.
 */
class DeclaredFailure {
  /**
   * @param {object} attributes
   * @param {boolean} attributes.retryable whether a retry may help
   * @param {boolean} attributes.transient whether the failure may pass within seconds
   */
  constructor ({ retryable, transient }) {
    /** @type {boolean} */
    this.retryable = retryable
    /** @type {boolean} */
    this.transient = transient

    Object.freeze(this)
  }
}

/**
 * Everything a stage declares in its static block: its name, its visible
 * label, the reasons it can fail for, each saying whether a retry may help
 * and whether the pipeline retries it on its own, and whether a job may be
 * paused or cancelled while it runs. The DSL
 * (StageDefinitionDsl) writes it; the pipeline reads it.
 * `validate()` enforces the rules a definition must follow, once.
 *
 * @example
 * const definition = new StageDefinition(CheckStage)
 * definition.declareName('check')
 * definition.declareFailure('TOO_LARGE', { retryable: true })
 * definition.declareFailure('NO_CONNECTION', { retryable: true, transient: true })
 * definition.retryable('TOO_LARGE') // true
 * definition.transient('TOO_LARGE') // false
 */
export class StageDefinition extends BaseDefinition {
  /** @type {string | null} */
  #name = null
  /** @type {string | null} */
  #label = null
  /** @type {Map<string, DeclaredFailure>} each declared reason → what it declared */
  #failures = new Map()
  /** @type {boolean} */
  #pausable = false
  /** @type {boolean} */
  #cancellable = false

  /**
   * @param {Function} stage the subclass the copy belongs to
   * @returns {StageDefinition} a copy to add to without changing this one, not validated yet
   */
  copy (stage) {
    const copy = new StageDefinition(stage)
    copy.#name = this.#name
    copy.#label = this.#label
    copy.#failures = new Map(this.#failures)
    copy.#pausable = this.#pausable
    copy.#cancellable = this.#cancellable
    return copy
  }

  /** @param {string} name */
  declareName (name) {
    this.#name = name
  }

  /** @param {string} label */
  declareLabel (label) {
    this.#label = label
  }

  /**
   * Declaring a reason again replaces it.
   *
   * @param {string} reason in capitals (`'SITE_UNREACHABLE'`)
   * @param {object} options
   * @param {boolean} options.retryable whether a retry may help
   * @param {boolean} [options.transient] whether the failure may pass within seconds, so the pipeline
   *   retries the stage on its own; only for a retryable reason
   */
  declareFailure (reason, { retryable, transient = false }) {
    this.#failures.set(reason, new DeclaredFailure({ retryable, transient }))
  }

  declarePausable () {
    this.#pausable = true
  }

  declareCancellable () {
    this.#cancellable = true
  }

  /** @returns {string | null} the stage's name, used in statuses and logs; null until declared */
  get name () {
    return this.#name
  }

  /** @returns {string | null} what the UI shows while a job is in this stage; null for a hidden stage */
  get label () {
    return this.#label
  }

  /** @returns {boolean} whether a job may be paused while the stage runs */
  get pausable () {
    return this.#pausable
  }

  /** @returns {boolean} whether a job may be cancelled while the stage runs */
  get cancellable () {
    return this.#cancellable
  }

  /**
   * @param {string} reason
   * @returns {boolean} whether a retry may help after a failure for this reason
   * @throws {import('../declarations/index.js').DeclarationError} when the stage did not declare the reason
   */
  retryable (reason) {
    return this.#declaredFailure(reason).retryable
  }

  /**
   * @param {string} reason
   * @returns {boolean} whether a failure for this reason may pass within seconds, so the pipeline
   *   retries the stage on its own
   * @throws {import('../declarations/index.js').DeclarationError} when the stage did not declare the reason
   */
  transient (reason) {
    return this.#declaredFailure(reason).transient
  }

  /**
   * The rules a stage's declarations must follow; checked the first time a
   * pipeline is built with the stage.
   *
   * @throws {import('../declarations/index.js').DeclarationError} naming the stage and what is wrong
   */
  validateDeclarations () {
    this.#nameMustBeDeclared()
    this.#failureReasonsMustBeInCapitals()
    this.#failureReasonsCannotBeTheInternalReason()
    this.#transientFailureReasonsMustBeRetryable()
  }

  /**
   * @param {string} reason
   * @returns {DeclaredFailure}
   */
  #declaredFailure (reason) {
    if (!this.#failures.has(reason)) {
      this.raiseDslDeclarationErrorWith(`failure reason "${reason}" is not declared; declare it with this.fails('${reason}', { retryable })`)
    }
    return this.#failures.get(reason)
  }

  #nameMustBeDeclared () {
    if (!this.#name) this.raiseDslDeclarationErrorWith('has no name; declare it with this.named(name)')
  }

  #failureReasonsMustBeInCapitals () {
    [...this.#failures.keys()]
      .filter(reason => !FAILURE_REASON_FORMAT.test(reason))
      .forEach(reason => this.raiseDslDeclarationErrorWith(`failure reason "${reason}" is not in capitals (SITE_UNREACHABLE)`))
  }

  #failureReasonsCannotBeTheInternalReason () {
    if (this.#failures.has(INTERNAL_REASON)) {
      this.raiseDslDeclarationErrorWith(`failure reason "${INTERNAL_REASON}" is reserved: the pipeline gives it to unexpected errors`)
    }
  }

  #transientFailureReasonsMustBeRetryable () {
    [...this.#failures.entries()]
      .filter(([, failure]) => failure.transient && !failure.retryable)
      .forEach(([reason]) => this.raiseDslDeclarationErrorWith(`failure reason "${reason}" is transient, so it must be retryable: declare it with { retryable: true, transient: true }`))
  }
}
