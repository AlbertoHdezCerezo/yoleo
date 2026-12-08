import { extend } from '../declarations/index.js'
import { FormatParserDefinitionDsl } from './mixins/format_parser_definition_dsl.js'
import { ParsedFile } from './parsed_file.js'

/**
 * The base of the format parsers: one per format YoLeo can send, which holds
 * everything YoLeo knows about that format. A format parser:
 *
 * - declares its format in its `static {}` block, with `this.format(name)`
 *   (the DSL in FormatParserDefinitionDsl);
 * - says whether a file is in its format from the file's first bytes, with
 *   `static matches(head)` (`head` is a `Uint8Array`), never from its name;
 * - extracts what it knows about the file with `async parse(blob)`. This
 *   class gives the format only; a format parser overrides it to add what
 *   it can tell (whether an EPUB is copy-protected, later the title, author,
 *   page count or cover), reading only what it needs of the blob.
 *
 * `FileParser` asks each format parser in turn whether it `matches`.
 *
 * @example
 * export class PdfParser extends BaseFormatParser {
 *   static {
 *     this.format('pdf')
 *   }
 *
 *   static matches (head) {
 *     return includesBytes(head.subarray(0, 1024), bytesOf('%PDF-'))
 *   }
 * }
 */
export class BaseFormatParser {
  static {
    extend(this, FormatParserDefinitionDsl)
  }

  /**
   * What this parser knows about a file in its format.
   *
   * @param {Blob} blob the file, held in memory
   * @returns {Promise<ParsedFile>} a supported file in this parser's format
   */
  async parse (blob) {
    return new ParsedFile({ format: this.constructor.definition.format, supported: true })
  }
}
