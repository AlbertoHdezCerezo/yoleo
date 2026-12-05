import { ParsedFile } from './parsed_file.js'
import { EpubParser } from './parsers/epub_parser.js'
import { PdfParser } from './parsers/pdf_parser.js'
import { unsupportedFormatOf } from './signatures.js'

/** How many of a file's first bytes are read to tell its format: every signature YoLeo knows is within them. */
const HEAD_SIZE = 4 * 1024

/**
 * Reads a file held in memory and tells what it is (DL-3). The format comes
 * from the file's first bytes, never from its name or what the site claimed:
 * the first format parser that recognises them parses the file, and the
 * file is supported. When none does, the format is only named
 * (`signatures.js`), so the user is told what the file was, and the file
 * is not supported.
 *
 * It is a plain library: no extension API, network or storage.
 *
 * @example
 * const parsed = await new FileParser().parse(blob)
 * parsed.format      // 'pdf' | 'epub' | 'html' | 'zip' | … | 'unknown'
 * parsed.supported   // true when a format parser handled it
 */
export class FileParser {
  /** @type {Array<typeof import('./base_format_parser.js').BaseFormatParser>} */
  #parsers

  /**
   * @param {object} [options]
   * @param {Array<typeof import('./base_format_parser.js').BaseFormatParser>} [options.parsers] the format parsers (`BaseFormatParser` subclasses), asked in this order
   */
  constructor ({ parsers = [PdfParser, EpubParser] } = {}) {
    this.#parsers = parsers
  }

  /**
   * What the file is. Reads its first bytes once, never the whole file;
   * the format parser that matches reads only what it needs.
   *
   * @param {Blob} blob the file, held in memory
   * @returns {Promise<ParsedFile>}
   */
  async parse (blob) {
    const head = new Uint8Array(await blob.slice(0, HEAD_SIZE).arrayBuffer())
    const Parser = this.#parsers.find((parser) => parser.matches(head))
    if (Parser) return new Parser().parse(blob)

    return new ParsedFile({ format: unsupportedFormatOf(head), supported: false })
  }
}
