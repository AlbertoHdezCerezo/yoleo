/**
 * Everything a format parser declares in its static block: the format it
 * handles. The DSL (FormatParserDefinitionDsl) writes it; BaseFormatParser
 * reads it.
 *
 * @example
 * const definition = new FormatParserDefinition(PdfParser)
 * definition.declareFormat('pdf')
 * definition.format // 'pdf'
 */
export class FormatParserDefinition {
  /** @type {Function} */
  #owner
  /** @type {string | null} */
  #format = null

  /**
   * @param {Function} owner the format parser class the definition belongs to
   */
  constructor (owner) {
    this.#owner = owner
  }

  /**
   * @param {Function} owner the subclass the copy belongs to
   * @returns {FormatParserDefinition} a copy to add to without changing this one
   */
  copy (owner) {
    const copy = new FormatParserDefinition(owner)
    copy.#format = this.#format
    return copy
  }

  /** @returns {Function} the format parser class the definition belongs to */
  get owner () {
    return this.#owner
  }

  /** @param {string} name the format's name (`'pdf'`) */
  declareFormat (name) {
    this.#format = name
  }

  /** @returns {string | null} the format the parser handles; `null` until it declares one */
  get format () {
    return this.#format
  }
}
