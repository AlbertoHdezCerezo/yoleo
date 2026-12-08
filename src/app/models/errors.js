/**
 * Base of the business errors the models throw: a rule of the domain that a
 * request breaks, which the managers rescue into an answer for the user. Each
 * model adds its own errors to this file. Their messages never hold a value
 * that is the user's, such as an e-mail address (SE-5).
 *
 * @example
 * try {
 *   await Account.connected()
 * } catch (error) {
 *   error instanceof DomainError // true
 * }
 */
export class DomainError extends Error {}
// Set on the prototype rather than read from the constructor, so the names
// survive minification.
DomainError.prototype.name = 'DomainError'

/** No account is connected, so nothing can be sent (DL-15). */
export class NoAccountError extends DomainError {}
NoAccountError.prototype.name = 'NoAccountError'

/** An account is asked to connect while one is already in use, connected or with its access lost (PA-3, PA-6). */
export class AccountAlreadyConnectedError extends DomainError {}
AccountAlreadyConnectedError.prototype.name = 'AccountAlreadyConnectedError'

/** An account is asked for a move its status does not allow, such as clearing a connected account. */
export class AccountStateError extends DomainError {}
AccountStateError.prototype.name = 'AccountStateError'

/** The default download configuration is asked to be destroyed: there is always one (CO-1). */
export class DefaultDownloadConfigurationError extends DomainError {}
DefaultDownloadConfigurationError.prototype.name = 'DefaultDownloadConfigurationError'

/** A download is asked for a move its latest attempt does not allow, such as retrying one that succeeded (SH-2). */
export class DownloadStateError extends DomainError {}
DownloadStateError.prototype.name = 'DownloadStateError'
