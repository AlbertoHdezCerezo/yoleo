import { definitionDsl } from '../../declarations/index.js'
import { FormatParserDefinition } from '../definition.js'

/**
 * The DSL, as a mixin of static members for a format parser class: the
 * declarations a format parser makes in its `static {}` block, each written
 * into the class's definition (`this.definition`). BaseFormatParser extends
 * itself with it.
 *
 * @example
 * export class PdfParser extends BaseFormatParser {
 *   static {
 *     this.format('pdf')
 *   }
 * }
 */
export const FormatParserDefinitionDsl = definitionDsl(FormatParserDefinition, {
  /**
   * Declares the format this parser handles.
   *
   * @param {string} name the format's name (`'pdf'`)
   */
  format (name) {
    this.definition.declareFormat(name)
  }
})
