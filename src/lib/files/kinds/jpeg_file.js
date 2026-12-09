import { BaseFile } from '../base_file.js'

const JPEG_SIGNATURE = Uint8Array.of(0xff, 0xd8, 0xff)

/** A JPEG image: YoLeo cannot send it. */
export class JpegFile extends BaseFile {
  static {
    this.format('jpeg')
  }

  /**
   * Whether the file starts with JPEG's signature.
   *
   * @param {import('../file_head.js').FileHead} head the file's first bytes
   * @returns {boolean}
   */
  static matches (head) {
    return head.startsWith(JPEG_SIGNATURE)
  }
}
