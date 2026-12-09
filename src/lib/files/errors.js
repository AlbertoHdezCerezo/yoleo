/**
 * Raised when a file cannot be read as the format its first bytes claim: a
 * ZIP whose directory is missing or damaged, an entry that does not inflate,
 * or a ZIP YoLeo does not read (ZIP64, an archive split over several files),
 * which is reported as damaged rather than misread. The message names the
 * part of the file that failed and its offsets or sizes, never the file's
 * name or link (SE-5).
 *
 * @example
 * try {
 *   await ZipArchive.open(blob)
 * } catch (error) {
 *   error instanceof DocumentError // true
 * }
 */
export class DocumentError extends Error {
  /**
   * @param {string} message what could not be read, with offsets and sizes only
   * @param {{ cause?: unknown }} [options] the original error, when there is one
   */
  constructor (message, { cause } = {}) {
    // Without a cause, no `cause` property at all, so logs do not show one.
    super(message, cause === undefined ? undefined : { cause })
  }
}
// Set on the prototype rather than read from the constructor, so the name
// survives minification.
DocumentError.prototype.name = 'DocumentError'
