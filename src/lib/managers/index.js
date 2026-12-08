/**
 * What a manager and the background script import: the base class, the
 * initialiser, a batch's outcome, and the error a manager's bugs raise. Wrong declarations
 * raise the declarations library's `DeclarationError`. See
 * docs/design/managers.md.
 *
 * @example
 * import { BaseManager } from '../../../lib/managers/index.js'
 */
export { BaseManager } from './base_manager.js'
export { BatchFailure, BatchOutcome } from './batch_outcome.js'
export { Initializer } from './initializer.js'
export { ManagerError } from './errors.js'
