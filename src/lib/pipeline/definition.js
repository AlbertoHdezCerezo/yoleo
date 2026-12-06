import { DeclarationError } from './errors.js'

/**
 * The reason the pipeline gives a job that a stage failed without one of its
 * declared reasons (a bug, an unexpected exception): YoLeo's own error, never
 * retryable. No stage may declare it.
 */
export const INTERNAL_REASON = 'INTERNAL'

// A failure reason is a code in capitals, words joined by underscores.
const FAILURE_REASON_FORMAT = /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/

/**
 * Everything a stage declares in its static block: its name, its visible
 * label, the reasons it can fail for, each saying whether a retry may help,
 * and whether a job may be paused or cancelled while it runs. The DSL of BaseStage writes it; the pipeline reads it. `validate()`
 * enforces the rules a definition must follow.
 *
 * @example
 * const definition = new StageDefinition(CheckStage)
 * definition.declareName('check')
 * definition.declareFailure('TOO_LARGE', { retryable: true })
 * definition.retryable('TOO_LARGE') // true
 */
export class StageDefinition {
  /** @type {{ name: string }} the stage class this definition belongs to */
  #stage
  /** @type {string | null} */
  #name = null
  /** @type {string | null} */
  #label = null
  /** @type {Map<string, boolean>} each declared reason → whether a retry may help */
  #failures = new Map()
  /** @type {boolean} */
  #pausable = false
  /** @type {boolean} */
  #cancellable = false

  /**
   * @param {{ name: string }} stage the stage class this definition belongs to
   */
  constructor (stage) {
    this.#stage = stage
  }

  /**
   * @param {{ name: string }} stage the subclass the copy belongs to
   * @returns {StageDefinition} a copy to add to without changing this one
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
   * @param {string} reason in capitals (`'SITE_UNREACHABLE'`)
   * @param {{ retryable: boolean }} options whether a retry may help; declaring a reason again replaces it
   */
  declareFailure (reason, { retryable }) {
    this.#failures.set(reason, retryable)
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
   * @throws {DeclarationError} when the stage did not declare the reason
   */
  retryable (reason) {
    if (!this.#failures.has(reason)) {
      this.#fail(`failure reason "${reason}" is not declared; declare it with this.fails('${reason}', { retryable })`)
    }
    return this.#failures.get(reason)
  }

  /**
   * Validates the definition against the rules a definition must follow.
   * Called when a pipeline is built with the stage.
   *
   * @throws {DeclarationError} naming the stage and what is wrong
   */
  validate () {
    this.#nameMustBeDeclared()
    this.#failureReasonsMustBeInCapitals()
    this.#failureReasonsCannotBeTheInternalReason()
  }

  #nameMustBeDeclared () {
    if (!this.#name) this.#fail('has no name; declare it with this.named(name)')
  }

  #failureReasonsMustBeInCapitals () {
    [...this.#failures.keys()]
      .filter(reason => !FAILURE_REASON_FORMAT.test(reason))
      .forEach(reason => this.#fail(`failure reason "${reason}" is not in capitals (SITE_UNREACHABLE)`))
  }

  #failureReasonsCannotBeTheInternalReason () {
    if (this.#failures.has(INTERNAL_REASON)) {
      this.#fail(`failure reason "${INTERNAL_REASON}" is reserved: the pipeline gives it to unexpected errors`)
    }
  }

  #fail (message) {
    throw new DeclarationError({ message: `${this.#stage.name}: ${message}`, stage: this.#stage.name })
  }
}
