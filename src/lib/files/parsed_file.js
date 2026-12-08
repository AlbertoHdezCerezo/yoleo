/**
 * @typedef {object} ParsedFileObject a parsed file as plain data, which can cross from the transfer host
 * @property {string} format
 * @property {boolean} supported
 * @property {boolean} copyProtected
 */

/**
 * What YoLeo learnt about a file from its bytes (DL-3):
 *
 * - `format`: what the file is (`'pdf'`, `'epub'`, `'html'`, `'zip'`, …,
 *   `'empty'` or `'unknown'`), whatever its name or the site claimed;
 * - `supported`: whether YoLeo can send it, that is, a format parser handled it.
 *   A file that is not supported is refused, and the user is told its format;
 * - `copyProtected`: whether it is locked to a reader app (DRM), which the
 *   reMarkable cannot open. A separate fact from the format: a copy-protected
 *   EPUB is still a supported EPUB. Only EPUBs are told so for now.
 *
 * The title, author, page count and cover are added by the ticket that extracts them.
 *
 * @example
 * const parsed = await new FileParser().parse(blob)
 * parsed.format         // 'epub'
 * parsed.supported      // true
 * parsed.copyProtected  // false
 */
export class ParsedFile {
  /**
   * @param {object} file
   * @param {string} file.format the format its bytes show
   * @param {boolean} file.supported whether a format parser handled it
   * @param {boolean} [file.copyProtected] whether it is copy-protected; false unless a format parser found so
   */
  constructor ({ format, supported, copyProtected = false }) {
    /** @type {string} */
    this.format = format
    /** @type {boolean} */
    this.supported = supported
    /** @type {boolean} */
    this.copyProtected = copyProtected
    Object.freeze(this)
  }

  /**
   * The parsed file a `toObject()` wrote.
   *
   * @param {ParsedFileObject} object
   * @returns {ParsedFile}
   */
  static fromObject ({ format, supported, copyProtected }) {
    return new ParsedFile({ format, supported, copyProtected })
  }

  /** @returns {ParsedFileObject} the parsed file as plain data, to cross from the transfer host */
  toObject () {
    return { format: this.format, supported: this.supported, copyProtected: this.copyProtected }
  }
}
