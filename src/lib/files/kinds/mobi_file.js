import { BaseFile } from '../base_file.js'

/** The Palm database type and creator of a MOBI book, and where they start. */
const MOBI_TYPE = 'BOOKMOBI'
const MOBI_TYPE_OFFSET = 60

/** A MOBI (Kindle) book: YoLeo cannot send it. */
export class MobiFile extends BaseFile {
  static {
    this.format('mobi')
  }

  /**
   * Whether the file is a MOBI book: `BOOKMOBI` at byte 60.
   *
   * @param {import('../file_head.js').FileHead} head the file's first bytes
   * @returns {boolean}
   */
  static matches (head) {
    return head.startsWith(MOBI_TYPE, { at: MOBI_TYPE_OFFSET })
  }
}
