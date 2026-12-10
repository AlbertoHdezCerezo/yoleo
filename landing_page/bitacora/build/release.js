import { FrontMatter } from './front_matter.js'
import { Markdown } from './markdown.js'

/**
 * @typedef {object} ReleaseData what the Bitácora's index renders of a release
 * @property {string} version
 * @property {string} id the id of its part of the index (`release-1.0.0`)
 * @property {string} title what the release is, in a few words (First public version)
 * @property {string} date YYYY-MM-DD
 * @property {string[]} highlights
 * @property {string} html its notes, rendered from Markdown; empty when it has none
 */

/**
 * A YoLeo release's notes: a Markdown file in `landing_page/bitacora/releases/`,
 * its header holding the version, the date, a title and the highlights. The
 * releases are shown on the Bitácora's index, each in a part of its own.
 *
 * @example
 * const release = Release.parse(text, { file: 'releases/1.0.0.md' })
 * release.highlights // ['Two-click downloads from any page', …]
 */
export class Release {
  /**
   * @param {object} options
   * @param {string} options.version
   * @param {string} options.title
   * @param {string} options.date YYYY-MM-DD
   * @param {string[]} options.highlights
   * @param {string} options.body the Markdown, possibly empty
   */
  constructor ({ version, title, date, highlights, body }) {
    Object.assign(this, { version, title, date, highlights, body })
  }

  /**
   * @param {string} text the file's content
   * @param {object} options
   * @param {string} options.file the file's path, which the errors name
   * @returns {Release}
   * @throws {import('./errors.js').FrontMatterError} when the header lacks a field
   */
  static parse (text, { file }) {
    const header = FrontMatter.parse(text, { file })
    return new Release({
      version: header.text('version'),
      title: header.text('title'),
      date: header.date('date'),
      highlights: header.list('highlights'),
      body: header.body
    })
  }

  /** @returns {string} the id of its part of the Bitácora's index */
  get id () {
    return `release-${this.version}`
  }

  /** @returns {string} its part of the index, from the site's root */
  get path () {
    return `bitacora/#${this.id}`
  }

  /** @returns {string} the notes rendered from Markdown */
  get html () {
    return new Markdown(this.body).html
  }

  /** @returns {ReleaseData} */
  toJSON () {
    const { version, id, title, date, highlights, html } = this
    return { version, id, title, date, highlights, html }
  }
}
