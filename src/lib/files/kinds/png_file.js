import { BaseFile } from '../base_file.js'

const PNG_SIGNATURE = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)

/** A PNG image: YoLeo cannot send it. */
export class PngFile extends BaseFile {
  static {
    this.format('png')
  }

  /**
   * Whether the file starts with PNG's signature.
   *
   * @param {import('../file_head.js').FileHead} head the file's first bytes
   * @returns {boolean}
   */
  static matches (head) {
    return head.startsWith(PNG_SIGNATURE)
  }
}
