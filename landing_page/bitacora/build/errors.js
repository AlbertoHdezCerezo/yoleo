/**
 * Base class of the errors the Bitácora's build raises. Every field passed
 * besides the message (the file, the field, the tag…) is copied onto the
 * error, so callers and tests can inspect it.
 */
export class BitacoraError extends Error {
  /** @param {{ message: string } & Record<string, unknown>} details */
  constructor ({ message, ...details }) {
    super(message)
    Object.assign(this, details)
  }
}
// Set on the prototype rather than read from the constructor, so the names survive minification.
BitacoraError.prototype.name = 'BitacoraError'

/** A Markdown file whose front-matter header is missing, malformed or lacks a field. */
export class FrontMatterError extends BitacoraError {}
FrontMatterError.prototype.name = 'FrontMatterError'

/** A post tagged with a tag that is not in TAGS (landing_page/bitacora/tags.js). */
export class UnknownTagError extends BitacoraError {}
UnknownTagError.prototype.name = 'UnknownTagError'
