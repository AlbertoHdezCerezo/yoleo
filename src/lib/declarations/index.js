/**
 * What a library that declares its classes imports. See
 * docs/design/declarations.md.
 *
 * @example
 * import { BaseDefinition, definitionDsl, extend } from '../declarations/index.js'
 */
export { extend } from './extend.js'
export { definitionDsl } from './definition_dsl.js'
export { BaseDefinition } from './base_definition.js'
export { Field } from './field.js'
export { Fields } from './fields.js'
export { ValidationRules } from './validation_rules.js'
export { ValidationsDsl } from './mixins/validations_dsl.js'
export { DeclarationsError, DeclarationError } from './errors.js'
export { ValidationError } from './validation_error.js'
export { propertyDescriptorOf, duplicatesIn } from './support.js'
