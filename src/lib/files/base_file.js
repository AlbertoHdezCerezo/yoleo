import { extend } from '../declarations/index.js'
import { FileHead } from './file_head.js'
import { FileDefinitionDsl } from './mixins/file_definition_dsl.js'
import {
  DocFile,
  EmptyFile,
  EpubFile,
  GifFile,
  HtmlFile,
  JpegFile,
  MobiFile,
  PdfFile,
  PngFile,
  RtfFile,
  UnknownFile
} from './kinds/index.js'

/**
 * A file held in memory, as the kind of file its bytes show (DL-3): its
 * name, its extension and the site's `Content-Type` are only claims. Each
 * kind is a subclass in `kinds/`, which:
 *
 * - declares its format, and whether YoLeo can send it, in its `static {}`
 *   block with `this.format(name, { supported })` (FileDefinitionDsl);
 * - says whether a file is of its kind from the file's first bytes, with
 *   `static matches(head)` (a FileHead).
 *
 * `BaseFile.from(blob)` asks each kind in turn. The kinds and this class
 * import each other, so import them from the library's `index.js`, which
 * loads them in an order that works.
 *
 * @example
 * const file = await BaseFile.from(blob)
 * file.format      // 'pdf' | 'epub' | 'html' | 'png' | … | 'empty' | 'unknown'
 * file.supported   // true for PDF and EPUB
 * file.toObject()  // { format, supported }: plain data, to cross from the transfer host
 */
export class BaseFile {
  static {
    extend(this, FileDefinitionDsl)
  }

  /** @returns {Array<typeof BaseFile>} the kinds `from` tells apart by their first bytes, asked in this order */
  static get kinds () {
    return [PdfFile, EpubFile, HtmlFile, PngFile, JpegFile, GifFile, MobiFile, DocFile, RtfFile]
  }

  /**
   * The kind of file the blob is, from its first 4 KiB, read once: never
   * the whole file.
   *
   * @param {Blob} blob the file, held in memory
   * @returns {Promise<BaseFile>} the first of `kinds` that matches; an EmptyFile when the blob has no
   *   bytes, an UnknownFile when no kind matches
   */
  static async from (blob) {
    const head = await FileHead.of(blob)
    if (head.isEmpty) return new EmptyFile(blob)
    return new (BaseFile.#headBasedMatching(head) ?? UnknownFile)(blob)
  }

  /**
   * @param {FileHead} head
   * @returns {typeof BaseFile | undefined} the first kind whose signature the head shows
   */
  static #headBasedMatching (head) {
    return BaseFile.kinds.find(kind => kind.matches(head))
  }

  /**
   * Whether the file's first bytes are this kind's format. Each kind in
   * `kinds` answers its own; a kind with no signature never matches.
   *
   * @param {FileHead} head the file's first bytes
   * @returns {boolean}
   */
  static matches (head) {
    return false
  }

  /** @type {Blob} */
  #blob

  /**
   * @param {Blob} blob the file, held in memory
   */
  constructor (blob) {
    this.#blob = blob
  }

  /** @returns {Blob} the file */
  get blob () {
    return this.#blob
  }

  /** @returns {string} the format its bytes show (`'pdf'`, `'html'`, …, `'empty'` or `'unknown'`) */
  get format () {
    return this.constructor.definition.format
  }

  /** @returns {boolean} whether YoLeo can send it: only PDF and EPUB open on the reMarkable */
  get supported () {
    return this.constructor.definition.supported
  }

  /** @returns {{ format: string, supported: boolean }} the file as plain data, to cross from the transfer host */
  toObject () {
    return { format: this.format, supported: this.supported }
  }
}
