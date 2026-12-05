import { BaseFormatParser } from '../base_format_parser.js'
import { bytesOf, includesBytes } from '../bytes.js'

/** Every PDF starts its header with it. */
const PDF_HEADER = bytesOf('%PDF-')

/** PDF readers accept leading junk before the header, as long as it starts within these first bytes. */
const PDF_HEADER_WINDOW = 1024

/** PDF files. */
export class PdfParser extends BaseFormatParser {
  static {
    this.format('pdf')
  }

  /**
   * Whether the file is a PDF: `%PDF-` within its first 1024 bytes.
   *
   * @param {Uint8Array} head the file's first bytes
   * @returns {boolean}
   */
  static matches (head) {
    return includesBytes(head.subarray(0, PDF_HEADER_WINDOW), PDF_HEADER)
  }
}
