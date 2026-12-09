/**
 * Base class of the errors the models library raises; a model's wrong
 * declarations raise the declarations library's DeclarationError instead.
 *
 * @example
 * try {
 *   new Download({ lnik: 'https://example.com/a.pdf' })
 * } catch (error) {
 *   error instanceof ModelError // true
 * }
 */
export class ModelError extends Error {}
// Set on the prototype rather than read from the constructor, so the names
// survive minification.
ModelError.prototype.name = 'ModelError'

/** A caller passes a model something it does not declare. */
export class ArgumentError extends ModelError {}
ArgumentError.prototype.name = 'ArgumentError'

/**
 * A model is asked to read or write the vault when it cannot: no database
 * is set, it declares no store, or it was destroyed and is saved again.
 */
export class PersistenceError extends ModelError {}
PersistenceError.prototype.name = 'PersistenceError'
