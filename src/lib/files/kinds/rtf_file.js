import { BaseFile } from '../base_file.js'

const RTF_SIGNATURE = '{\\rtf'

/** An RTF document: YoLeo cannot send it. */
export class RtfFile extends BaseFile {
  static {
    this.format('rtf')
  }

  /**
   * Whether the file starts with `{\rtf`.
   *
   * @param {import('../file_head.js').FileHead} head the file's first bytes
   * @returns {boolean}
   */
  static matches (head) {
    return head.startsWith(RTF_SIGNATURE)
  }
}
