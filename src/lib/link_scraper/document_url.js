/**
 * The address of a document found on a web page, and what YoLeo reads from
 * it: the name its file goes by and the site it is on.
 *
 * @example
 * const address = new DocumentUrl('https://arxiv.org/papers/Attention%20paper.pdf')
 * address.fileName                              // 'Attention paper.pdf'
 * address.hostname                              // 'arxiv.org'
 * new DocumentUrl('https://arxiv.org/').fileName // 'arxiv.org'
 */
export class DocumentUrl {
  /** @type {URL} */
  #url

  /**
   * @param {string | URL} url the document's absolute URL
   */
  constructor (url) {
    this.#url = new URL(url)
  }

  /** @returns {string} the last segment of the path, decoded, or the host when the path has none */
  get fileName () {
    const segment = this.#url.pathname.split('/').at(-1)
    if (!segment) return this.hostname

    try {
      return decodeURIComponent(segment)
    } catch {
      // A malformed escape (`%E0`) is still a readable name as written.
      return segment
    }
  }

  /** @returns {string} the host, without its port */
  get hostname () {
    return this.#url.hostname
  }
}
