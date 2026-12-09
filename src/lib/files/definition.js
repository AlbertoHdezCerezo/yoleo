/**
 * Everything a kind of file declares in its static block: its format and
 * whether YoLeo can send it. The DSL (FileDefinitionDsl) writes it; BaseFile
 * reads it.
 *
 * @example
 * const definition = new FileDefinition(PdfFile)
 * definition.declareFormat('pdf', { supported: true })
 * definition.format    // 'pdf'
 * definition.supported // true
 */
export class FileDefinition {
  /** @type {Function} */
  #owner
  /** @type {string | null} */
  #format = null
  /** @type {boolean} */
  #supported = false

  /**
   * @param {Function} owner the kind of file the definition belongs to
   */
  constructor (owner) {
    this.#owner = owner
  }

  /**
   * @param {Function} owner the subclass the copy belongs to
   * @returns {FileDefinition} a copy to add to without changing this one
   */
  copy (owner) {
    const copy = new FileDefinition(owner)
    copy.#format = this.#format
    copy.#supported = this.#supported
    return copy
  }

  /** @returns {Function} the kind of file the definition belongs to */
  get owner () {
    return this.#owner
  }

  /**
   * @param {string} name the format's name (`'pdf'`)
   * @param {object} [options]
   * @param {boolean} [options.supported] whether YoLeo can send a file of this format
   */
  declareFormat (name, { supported = false } = {}) {
    this.#format = name
    this.#supported = supported
  }

  /** @returns {string | null} the format; `null` until the kind declares one */
  get format () {
    return this.#format
  }

  /** @returns {boolean} whether YoLeo can send a file of this format; false until declared so */
  get supported () {
    return this.#supported
  }
}
