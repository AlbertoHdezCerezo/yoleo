/**
 * Raised when the vault cannot do what it was asked: the database does not
 * open, a store was not declared, a record has no id, or the browser refuses
 * a read or a write. The message names the database or the store, the
 * operation and the record's id, never the record's contents (SE-5: links and
 * names are the user's).
 *
 * @example
 * try {
 *   database.store('nope')
 * } catch (error) {
 *   error instanceof StorageError // true
 * }
 */
export class StorageError extends Error {}
// Set on the prototype rather than read from the constructor, so the names
// survive minification.
StorageError.prototype.name = 'StorageError'

/** `Store#update` was asked to change a record that is not there. */
export class RecordNotFoundError extends StorageError {}
RecordNotFoundError.prototype.name = 'RecordNotFoundError'

/** The browser has no room left for YoLeo's data (a `QuotaExceededError`). */
export class StorageFullError extends StorageError {}
StorageFullError.prototype.name = 'StorageFullError'
