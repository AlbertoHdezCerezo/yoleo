import { DomainError } from '../../models/errors.js'

/** The Manager was opened on its own, or the tab it was opened from is closed: there is no page to read. */
export class NoPageError extends DomainError {}
// Set on the prototype rather than read from the constructor, so the name
// survives minification.
NoPageError.prototype.name = 'NoPageError'
