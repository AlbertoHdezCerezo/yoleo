/**
 * What a model imports: the base class and the errors. A model's validation
 * errors are the declarations library's ValidationError.
 *
 * @example
 * import { BaseModel } from '../lib/models/index.js'
 */
export { BaseModel } from './base_model.js'
export { ModelError, ArgumentError, PersistenceError } from './errors.js'
