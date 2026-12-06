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
export { DeclarationsError, DeclarationError } from './errors.js'
export { propertyDescriptorOf, duplicatesIn } from './support.js'
