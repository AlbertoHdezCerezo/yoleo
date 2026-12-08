import { DocumentDomScanner } from '../../lib/link_scraper/index.js'

/**
 * A web page the reader has open, as YoLeo copied it: an inert document,
 * parsed inside YoLeo's page, with the page's address and media type. No
 * script in it runs and nothing in it loads. It is the reader's: never
 * logged nor kept (SE-5).
 *
 * @example
 * const page = Page.fromSnapshot({ html, url, baseUrl, contentType })
 * page.links() // its DocumentLinks, in page order; none when it links to no document
 */
export class Page {
  /**
   * @param {import('./tab.js').PageSnapshot} snapshot what the page gave back
   * @returns {Page}
   */
  static fromSnapshot ({ html, url, baseUrl, contentType }) {
    const document = new window.DOMParser().parseFromString(html, 'text/html')
    // A copy has YoLeo's address: its relative links must resolve against the reader's page
    const base = document.createElement('base')
    base.href = baseUrl
    document.head.prepend(base)

    return new Page({ document, url, contentType })
  }

  /**
   * @param {object} attributes
   * @param {Document} attributes.document the copy
   * @param {string} attributes.url the page's address
   * @param {string} attributes.contentType the page's media type
   */
  constructor ({ document, url, contentType }) {
    /** @type {Document} */
    this.document = document
    /** @type {string} */
    this.url = url
    /** @type {string} */
    this.contentType = contentType

    Object.freeze(this)
  }

  /**
   * A copy has YoLeo's address and is always HTML, so the scanner reads the
   * page's own address and media type, to list a page that is itself a PDF.
   *
   * @returns {import('../../lib/link_scraper/index.js').DocumentLink[]} its document links, in page order
   */
  links () {
    return new DocumentDomScanner(this.document, { url: this.url, contentType: this.contentType }).scan()
  }
}
