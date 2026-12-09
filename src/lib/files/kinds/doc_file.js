import { BaseFile } from '../base_file.js'

/** An OLE compound file's signature, which is how Word wrote documents before .docx. */
const OLE_SIGNATURE = Uint8Array.of(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)

/** An old Word document: YoLeo cannot send it. */
export class DocFile extends BaseFile {
  static {
    this.format('doc')
  }

  /**
   * Whether the file starts with an OLE compound file's signature.
   *
   * @param {import('../file_head.js').FileHead} head the file's first bytes
   * @returns {boolean}
   */
  static matches (head) {
    return head.startsWith(OLE_SIGNATURE)
  }
}
