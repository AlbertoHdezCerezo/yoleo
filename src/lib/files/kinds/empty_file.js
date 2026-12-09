import { BaseFile } from '../base_file.js'

/** A file with no bytes at all: the site sent nothing. */
export class EmptyFile extends BaseFile {
  static {
    this.format('empty')
  }
}
