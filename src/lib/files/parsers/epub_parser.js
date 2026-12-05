import { BaseFormatParser } from '../base_format_parser.js'
import { bytesOf, hasBytesAt } from '../bytes.js'

// Where a ZIP local file header (the start of each entry) keeps what is read here; numbers are little-endian.
const ZIP_LOCAL_FILE_HEADER = bytesOf('PK\x03\x04')
const NAME_LENGTH_OFFSET = 26
const EXTRA_FIELD_LENGTH_OFFSET = 28
const NAME_OFFSET = 30

const MIMETYPE_ENTRY = 'mimetype'
const EPUB_MIMETYPE = 'application/epub+zip'

const uint16At = (head, offset) => head[offset] | (head[offset + 1] << 8)

/**
 * Whether `head` starts with a ZIP entry called `name` whose bytes start
 * with `content` (so the entry is stored uncompressed).
 *
 * @param {Uint8Array} head the file's first bytes
 * @param {string} name
 * @param {string} content
 * @returns {boolean}
 */
const startsWithZipEntry = (head, name, content) => {
  const nameBytes = bytesOf(name)
  const nameLength = uint16At(head, NAME_LENGTH_OFFSET)
  const contentOffset = NAME_OFFSET + nameLength + uint16At(head, EXTRA_FIELD_LENGTH_OFFSET)
  return hasBytesAt(head, ZIP_LOCAL_FILE_HEADER) &&
    nameLength === nameBytes.length &&
    hasBytesAt(head, nameBytes, NAME_OFFSET) &&
    hasBytesAt(head, bytesOf(content), contentOffset)
}

/** EPUB books. */
export class EpubParser extends BaseFormatParser {
  static {
    this.format('epub')
  }

  /**
   * Whether the file is an EPUB: a ZIP whose first entry is `mimetype`,
   * holding `application/epub+zip`, as the EPUB standard requires. Any
   * other ZIP is not a book.
   *
   * @param {Uint8Array} head the file's first bytes
   * @returns {boolean}
   */
  static matches (head) {
    return startsWithZipEntry(head, MIMETYPE_ENTRY, EPUB_MIMETYPE)
  }
}
