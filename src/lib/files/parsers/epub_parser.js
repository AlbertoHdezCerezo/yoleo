import { BaseFormatParser } from '../base_format_parser.js'
import { bytesOf, hasBytesAt } from '../bytes.js'
import { ParsedFile } from '../parsed_file.js'
import { ZipArchive } from '../zip/zip_archive.js'

// Where a ZIP local file header (the start of each entry) keeps what is read here; numbers are little-endian.
const ZIP_LOCAL_FILE_HEADER = bytesOf('PK\x03\x04')
const NAME_LENGTH_OFFSET = 26
const EXTRA_FIELD_LENGTH_OFFSET = 28
const NAME_OFFSET = 30

const MIMETYPE_ENTRY = 'mimetype'
const EPUB_MIMETYPE = 'application/epub+zip'

// The licence each copy-protection scheme adds to the book: Adobe ADEPT, Apple FairPlay, Readium LCP.
const PROTECTION_LICENCES = ['META-INF/rights.xml', 'META-INF/sinf.xml', 'META-INF/license.lcpl']

// Lists every entry the book encrypts, and how.
const ENCRYPTION_ENTRY = 'META-INF/encryption.xml'

// Font obfuscation, the IDPF's and Adobe's: many books that are not protected use it, and the reMarkable opens them.
const FONT_OBFUSCATION_ALGORITHMS = ['http://www.idpf.org/2008/embedding', 'http://ns.adobe.com/pdf/enc#RC']

// The Algorithm of every EncryptionMethod, whatever its namespace prefix. A regular expression, as no DOMParser
// is sure to be there in the transfer host.
const ENCRYPTION_ALGORITHM = /<(?:[\w.-]+:)?EncryptionMethod\b[^>]*?\bAlgorithm\s*=\s*(["'])(.*?)\1/g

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

/**
 * Whether the book in `archive` is copy-protected: it carries the licence of
 * a copy-protection scheme, or its `encryption.xml` encrypts an entry with
 * anything but font obfuscation. `encryption.xml` alone is not enough.
 *
 * @param {ZipArchive} archive the EPUB
 * @returns {Promise<boolean>}
 * @throws {import('../errors.js').DocumentError} when `encryption.xml` cannot be read
 */
const isCopyProtected = async (archive) => {
  if (PROTECTION_LICENCES.some((licence) => archive.has(licence))) return true
  if (!archive.has(ENCRYPTION_ENTRY)) return false

  const encryption = await archive.text(ENCRYPTION_ENTRY)
  const algorithms = Array.from(encryption.matchAll(ENCRYPTION_ALGORITHM), ([, , algorithm]) => algorithm)
  return algorithms.some((algorithm) => !FONT_OBFUSCATION_ALGORITHMS.includes(algorithm))
}

/** EPUB books, which are ZIP archives. */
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

  /**
   * A supported EPUB, and whether it is copy-protected (DRM), which the
   * reMarkable cannot open. Reads the ZIP's directory at the end of the
   * file, and `encryption.xml` when there is one, never the whole book.
   *
   * @param {Blob} blob the file, held in memory
   * @returns {Promise<ParsedFile>}
   * @throws {import('../errors.js').DocumentError} when the ZIP cannot be read
   */
  async parse (blob) {
    const copyProtected = await isCopyProtected(await ZipArchive.open(blob))
    return new ParsedFile({ format: this.constructor.definition.format, supported: true, copyProtected })
  }
}
