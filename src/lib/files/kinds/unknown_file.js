import { BaseFile } from '../base_file.js'

/** A file no kind recognises, a ZIP that is not an EPUB among them: YoLeo cannot send it. */
export class UnknownFile extends BaseFile {
  static {
    this.format('unknown')
  }
}
