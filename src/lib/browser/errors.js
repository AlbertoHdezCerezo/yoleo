/**
 * Raised when the build is for a browser YoLeo has no extension API for: a
 * target `extensionApi` has no case for, or none at all (Jest, Storybook).
 *
 * @example
 * try {
 *   extensionApi('safari')
 * } catch (error) {
 *   error instanceof UnsupportedBrowserError // true
 * }
 */
export class UnsupportedBrowserError extends Error {}
// Set on the prototype rather than read from the constructor, so the name
// survives minification.
UnsupportedBrowserError.prototype.name = 'UnsupportedBrowserError'
