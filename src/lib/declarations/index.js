/**
 * What a library that declares its classes imports: the DSL plumbing, the
 * fields a model or an event declares, its own validations and the errors
 * they report. See docs/design/declarations.md; the rules a field applies
 * are the validations library's (docs/design/validations.md).
 *
 * @example
 * import { BaseDefinition, definitionDsl, extend } from '../declarations/index.js'
 */
export { extend } from './extend.js'
export { include } from './include.js'
export { definitionDsl } from './definition_dsl.js'
export { BaseDefinition } from './base_definition.js'
export { FieldDeclaration } from './field_declaration.js'
export { Validations } from './validations.js'
export { ValidationsDsl } from './mixins/validations_dsl.js'
export { ValidationError } from './validation_error.js'
export { DeclarationError } from './errors.js'
export { propertyDescriptorOf, duplicatesIn } from './support.js'
