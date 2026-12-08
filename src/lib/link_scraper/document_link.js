/** @typedef {'pdf' | 'epub'} DocumentFormat */

/**
 * A plain copy of a {@link DocumentLink}, safe to send in an extension message
 * (structured clone).
 *
 * @typedef {object} DocumentLinkObject
 * @property {string} url
 * @property {DocumentFormat} format
 * @property {string} text
 */

/**
 * A link to a document found on a web page: where it points, its format as the
 * page tells it, and the text the reader sees for it. The format is a guess
 * from the page; the parse stage confirms it from the file's bytes.
 *
 * @example
 * const link = new DocumentLink({
 *   url: 'https://example.com/papers/attention.pdf',
 *   format: 'pdf',
 *   text: 'Attention is all you need'
 * })
 * DocumentLink.fromObject(link.toObject()) // an equal DocumentLink, on the other side of a message
 */
export class DocumentLink {
  /**
   * Builds a link back from the plain object {@link DocumentLink#toObject} gave.
   *
   * @param {DocumentLinkObject} object
   * @returns {DocumentLink}
   */
  static fromObject ({ url, format, text }) {
    return new DocumentLink({ url, format, text })
  }

  /**
   * @param {object} attributes
   * @param {string} attributes.url the document's absolute http(s) URL, without a hash
   * @param {DocumentFormat} attributes.format
   * @param {string} attributes.text what the page shows for the link
   */
  constructor ({ url, format, text }) {
    /** @type {string} */
    this.url = url
    /** @type {DocumentFormat} */
    this.format = format
    /** @type {string} */
    this.text = text

    Object.freeze(this)
  }

  /**
   * The link as a plain object, to send in a message.
   *
   * @returns {DocumentLinkObject}
   */
  toObject () {
    return { url: this.url, format: this.format, text: this.text }
  }
}
