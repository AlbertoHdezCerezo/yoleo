/**
 * Raised when a registry's index cannot be written as its files and folders
 * are named: two of the files and folders one index exports share a name
 * (`forms_controller.js` next to `forms/`, or a root's namespace next to a
 * folder of that name). A registry's wrong declarations raise the
 * declarations library's DeclarationError instead.
 *
 * @example
 * try {
 *   registry.generateExportIndex()
 * } catch (error) {
 *   error instanceof RegistryError // true
 * }
 */
export class RegistryError extends Error {}
// Set on the prototype rather than read from the constructor, so the name survives minification.
RegistryError.prototype.name = 'RegistryError'
