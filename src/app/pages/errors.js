import { DomainError } from '../models/errors.js'

/**
 * YoLeo cannot read the page the reader is on: a browser page (settings, a
 * new tab, the store), a page it was not given access to, or one the scan
 * could not run in. New download says it cannot read the page.
 */
export class PageUnreadableError extends DomainError {}
// Set on the prototype rather than read from the constructor, so the names
// survive minification.
PageUnreadableError.prototype.name = 'PageUnreadableError'

/** The Manager was opened on its own, or the tab it was opened from is closed: there is no page to read. */
export class NoPageError extends DomainError {}
NoPageError.prototype.name = 'NoPageError'
