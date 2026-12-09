import { BaseFile } from '../base_file.js'

const GIF_SIGNATURES = ['GIF87a', 'GIF89a']

/** A GIF image: YoLeo cannot send it. */
export class GifFile extends BaseFile {
  static {
    this.format('gif')
  }

  /**
   * Whether the file starts with either version of GIF's signature.
   *
   * @param {import('../file_head.js').FileHead} head the file's first bytes
   * @returns {boolean}
   */
  static matches (head) {
    return GIF_SIGNATURES.some(signature => head.startsWith(signature))
  }
}
