import { definitionDsl } from '../../declarations/index.js'
import { FileDefinition } from '../definition.js'

/**
 * The DSL, as a mixin of static members for a kind of file: the declarations
 * a kind makes in its `static {}` block, each written into the class's
 * definition (`this.definition`). BaseFile extends itself with it.
 *
 * @example
 * export class PdfFile extends BaseFile {
 *   static {
 *     this.format('pdf', { supported: true })
 *   }
 * }
 */
export const FileDefinitionDsl = definitionDsl(FileDefinition, {
  /**
   * Declares the kind's format, and whether YoLeo can send it.
   *
   * @param {string} name the format's name (`'pdf'`)
   * @param {object} [options]
   * @param {boolean} [options.supported] whether YoLeo can send it; not unless declared
   */
  format (name, { supported = false } = {}) {
    this.definition.declareFormat(name, { supported })
  }
})
