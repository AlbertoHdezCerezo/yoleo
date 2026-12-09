import { BaseFile } from '../base_file.js'

/** Every PDF starts its header with it. */
const PDF_HEADER = '%PDF-'

/** PDF readers accept leading junk before the header, as long as it starts within these first bytes. */
const PDF_HEADER_WINDOW = 1024

/** A PDF document. */
export class PdfFile extends BaseFile {
  static {
    this.format('pdf', { supported: true })
  }

  /**
   * Whether the file is a PDF: `%PDF-` within its first 1024 bytes.
   *
   * @param {import('../file_head.js').FileHead} head the file's first bytes
   * @returns {boolean}
   */
  static matches (head) {
    return head.includes(PDF_HEADER, { within: PDF_HEADER_WINDOW })
  }
}
