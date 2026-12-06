/**
 * Base class of every error of the declarations library: those it raises,
 * and the ValidationErrors an instance's values are reported with.
 *
 * @example
 * try {
 *   new Pipeline({ stages: [NamelessStage] })
 * } catch (error) {
 *   error instanceof DeclarationsError // true
 * }
 */
export class DeclarationsError extends Error {}
// Set on the prototype rather than read from the constructor, so the names
// survive minification.
DeclarationsError.prototype.name = 'DeclarationsError'

/**
 * A class's static block declares something wrong, or the class uses what it
 * did not declare. Raised by every library that declares its classes (models,
 * stages, components), always naming the class.
 *
 * @example
 * new DeclarationError({ message: 'CheckStage: has no name', owner: 'CheckStage' }).owner // 'CheckStage'
 */
export class DeclarationError extends DeclarationsError {
  /**
   * @param {object} options
   * @param {string} options.message
   * @param {string} options.owner the name of the class whose declarations are wrong
   * @param {unknown} [options.cause] the error that revealed it, when another library found it
   */
  constructor ({ message, owner, cause }) {
    super(message, { cause })
    /** @type {string} */
    this.owner = owner
  }
}
DeclarationError.prototype.name = 'DeclarationError'
