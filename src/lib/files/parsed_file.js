/**
 * @typedef {object} ParsedFileObject a parsed file as plain data, which can cross from the transfer host
 * @property {string} format
 * @property {boolean} supported
 */

/**
 * What YoLeo learnt about a file from its bytes (DL-3):
 *
 * - `format`: what the file is (`'pdf'`, `'epub'`, `'html'`, `'zip'`, …,
 *   `'empty'` or `'unknown'`), whatever its name or the site claimed;
 * - `supported`: whether YoLeo can send it, that is, a format parser handled it.
 *   A file that is not supported is refused, and the user is told its format.
 *
 * The title, author, page count and cover are added by the ticket that extracts them.
 *
 * @example
 * const parsed = await new FileParser().parse(blob)
 * parsed.format      // 'epub'
 * parsed.supported   // true
 */
export class ParsedFile {
  /**
   * @param {object} file
   * @param {string} file.format the format its bytes show
   * @param {boolean} file.supported whether a format parser handled it
   */
  constructor ({ format, supported }) {
    /** @type {string} */
    this.format = format
    /** @type {boolean} */
    this.supported = supported
    Object.freeze(this)
  }

  /**
   * The parsed file a `toObject()` wrote.
   *
   * @param {ParsedFileObject} object
   * @returns {ParsedFile}
   */
  static fromObject ({ format, supported }) {
    return new ParsedFile({ format, supported })
  }

  /** @returns {ParsedFileObject} the parsed file as plain data, to cross from the transfer host */
  toObject () {
    return { format: this.format, supported: this.supported }
  }
}
