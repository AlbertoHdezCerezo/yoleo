/**
 * What a model imports: the base class and the errors. `Attribute` is shared
 * with the events library, which declares its fields with the same rules.
 *
 * @example
 * import { BaseModel } from '../lib/model/index.js'
 */
export { BaseModel } from './base_model.js'
export { Attribute } from './attribute.js'
export { ModelError, DeclarationError, ArgumentError, ValidationError, PersistenceError } from './errors.js'
