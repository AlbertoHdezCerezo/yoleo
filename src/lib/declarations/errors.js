/**
 * A class's static block declares something wrong, or the class uses what it
 * did not declare. Raised by every library that declares its classes (models,
 * stages, components), always naming the class.
 *
 * @example
 * new DeclarationError({ message: 'CheckStage: has no name', owner: 'CheckStage' }).owner // 'CheckStage'
 */
export class DeclarationError extends Error {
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
// Set on the prototype rather than read from the constructor, so the name
// survives minification.
DeclarationError.prototype.name = 'DeclarationError'
