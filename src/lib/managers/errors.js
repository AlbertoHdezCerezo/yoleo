/**
 * A bug in a manager: it replies with an event it does not declare, or it
 * has no `run`. A manager's wrong declarations raise the declarations
 * library's DeclarationError instead.
 *
 * @example
 * class StartManager extends BaseManager {
 *   static { this.triggeredBy(StartDownload) }
 *   async run () { return this.reply(DownloadStarted, { download }) } // throws ManagerError
 * }
 */
export class ManagerError extends Error {}
// Set on the prototype rather than read from the constructor, so the name
// survives minification.
ManagerError.prototype.name = 'ManagerError'
