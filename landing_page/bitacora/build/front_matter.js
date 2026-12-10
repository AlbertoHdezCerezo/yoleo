import { FrontMatterError } from './errors.js'

/** The header between two `---` lines at the top of the file, and the Markdown after it. */
const DOCUMENT = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/
/** A `key: value` line; an empty value opens a list. */
const FIELD = /^([a-z]+):\s*(.*)$/
/** An item of the list opened by the field above it. */
const ITEM = /^\s+-\s+(.+)$/
/** A date as the header writes it: 2026-12-01. */
const DATE = /^\d{4}-\d{2}-\d{2}$/

/**
 * A Bitácora file: its front-matter header and its Markdown body. The header
 * is a fixed, small subset of YAML: one `key: value` per line, or a key with
 * an empty value followed by its list, one `  - item` per line.
 *
 * @example
 * const file = FrontMatter.parse(text, { file: 'posts/why-yoleo-exists.md' })
 * file.text('title') // 'Why YoLeo exists'
 * file.list('tags')  // ['story']
 * file.body          // the Markdown after the header
 */
export class FrontMatter {
  /** @type {string} */
  #file
  /** @type {Map<string, string | string[]>} */
  #fields
  /** @type {string} */
  #body

  /**
   * @param {object} options
   * @param {string} options.file the file's path, which the errors name
   * @param {Map<string, string | string[]>} options.fields the header's fields
   * @param {string} options.body the Markdown after the header
   */
  constructor ({ file, fields, body }) {
    this.#file = file
    this.#fields = fields
    this.#body = body
  }

  /**
   * @param {string} text the file's content
   * @param {object} options
   * @param {string} options.file the file's path, which the errors name
   * @returns {FrontMatter}
   * @throws {FrontMatterError} when the file has no header, or a header line is neither a field nor a list item
   */
  static parse (text, { file }) {
    const document = text.replace(/\r\n/g, '\n').match(DOCUMENT)
    if (!document) throw new FrontMatterError({ message: `${file} has no front-matter header between --- lines`, file })

    const [, header, body] = document
    const fields = new Map()
    header.split('\n').filter((line) => line.trim() !== '').reduce((key, line) => {
      const field = line.match(FIELD)
      if (field) {
        fields.set(field[1], field[2] === '' ? [] : field[2].trim())
        return field[1]
      }
      const item = line.match(ITEM)
      if (item && Array.isArray(fields.get(key))) {
        fields.get(key).push(item[1].trim())
        return key
      }
      throw new FrontMatterError({ message: `${file} has a header line that is neither "key: value" nor "  - item": "${line}"`, file, line })
    }, null)

    return new FrontMatter({ file, fields, body: body.trim() })
  }

  /** @returns {string} the Markdown after the header */
  get body () {
    return this.#body
  }

  /**
   * @param {string} name
   * @returns {string} the field's text
   * @throws {FrontMatterError} when the field is missing or is a list
   */
  text (name) {
    const value = this.#fields.get(name)
    if (typeof value !== 'string') throw this.#missing(name, 'a text')
    return value
  }

  /**
   * @param {string} name
   * @returns {string} the field's date, as written (2026-12-01)
   * @throws {FrontMatterError} when the field is missing or not a YYYY-MM-DD date
   */
  date (name) {
    const value = this.#fields.get(name)
    if (typeof value !== 'string' || !DATE.test(value) || Number.isNaN(Date.parse(value))) throw this.#missing(name, 'a YYYY-MM-DD date')
    return value
  }

  /**
   * @param {string} name
   * @returns {string[]} the field's list, with at least one item
   * @throws {FrontMatterError} when the field is missing, not a list or empty
   */
  list (name) {
    const value = this.#fields.get(name)
    if (!Array.isArray(value) || value.length === 0) throw this.#missing(name, 'a list of one item or more')
    return [...value]
  }

  #missing (field, expected) {
    return new FrontMatterError({ message: `${this.#file} needs "${field}" in its header, as ${expected}`, file: this.#file, field })
  }
}
