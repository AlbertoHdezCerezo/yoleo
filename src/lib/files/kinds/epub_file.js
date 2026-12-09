import { BaseFile } from '../base_file.js'

/** @typedef {import('../file_head.js').FileHead} FileHead */

// Where a ZIP local file header (the start of each entry) keeps what is read here; numbers are little-endian.
const ZIP_LOCAL_FILE_HEADER = 'PK\x03\x04'
const NAME_LENGTH_OFFSET = 26
const EXTRA_FIELD_LENGTH_OFFSET = 28
const NAME_OFFSET = 30

const MIMETYPE_ENTRY = 'mimetype'
const EPUB_MIMETYPE = 'application/epub+zip'

/**
 * Whether the head starts with a ZIP entry called `name` whose bytes start
 * with `content` (so the entry is stored uncompressed).
 *
 * @param {FileHead} head the file's first bytes
 * @param {string} name ASCII
 * @param {string} content ASCII
 * @returns {boolean}
 */
const startsWithZipEntry = (head, name, content) => {
  const nameLength = head.uint16At(NAME_LENGTH_OFFSET)
  const contentOffset = NAME_OFFSET + nameLength + head.uint16At(EXTRA_FIELD_LENGTH_OFFSET)
  return head.startsWith(ZIP_LOCAL_FILE_HEADER) &&
    nameLength === name.length &&
    head.startsWith(name, { at: NAME_OFFSET }) &&
    head.startsWith(content, { at: contentOffset })
}

/** An EPUB book. */
export class EpubFile extends BaseFile {
  static {
    this.format('epub', { supported: true })
  }

  /**
   * Whether the file is an EPUB: a ZIP whose first entry is `mimetype`,
   * holding `application/epub+zip`, as the EPUB standard requires. Any
   * other ZIP is not a book.
   *
   * @param {FileHead} head the file's first bytes
   * @returns {boolean}
   */
  static matches (head) {
    return startsWithZipEntry(head, MIMETYPE_ENTRY, EPUB_MIMETYPE)
  }
}
