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

/**
 * The tab's page cannot be read: a browser page (settings, a new tab, the
 * store), a page YoLeo was not given access to, or one the browser does not
 * let it run in.
 *
 * @example
 * try {
 *   await tab.page()
 * } catch (error) {
 *   error instanceof PageUnreadableError // true
 * }
 */
export class PageUnreadableError extends Error {}
// Set on the prototype, as above, so the name survives minification.
PageUnreadableError.prototype.name = 'PageUnreadableError'
