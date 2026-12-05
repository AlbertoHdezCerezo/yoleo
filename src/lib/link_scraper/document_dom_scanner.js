import { DocumentLink } from './document_link.js'

/** The schemes YoLeo can fetch a document from; any other link is skipped. */
const WEB_PROTOCOLS = Object.freeze(['http:', 'https:'])

/** @type {Readonly<Record<string, import('./document_link.js').DocumentFormat>>} */
const FORMATS_BY_EXTENSION = Object.freeze({ pdf: 'pdf', epub: 'epub' })

/** @type {Readonly<Record<string, import('./document_link.js').DocumentFormat>>} */
const FORMATS_BY_MEDIA_TYPE = Object.freeze({ 'application/pdf': 'pdf', 'application/epub+zip': 'epub' })

/**
 * Finds the links to PDF and EPUB documents on a web page. It only reads the
 * page's DOM (no extension API, no network, no storage), so it runs inside the
 * reader's page and the background never parses other people's HTML.
 *
 * @example
 * const scanner = new DocumentDomScanner(document)
 * const links = scanner.scan()
 * links[0].url    // 'https://example.com/papers/attention.pdf'
 * links[0].format // 'pdf'
 */
export class DocumentDomScanner {
  /** @type {Document} */
  #document

  /**
   * @param {Document} document the page to read
   */
  constructor (document) {
    this.#document = document
  }

  /**
   * Reads the page as it is now and returns its document links, in page order,
   * each URL once with the text of its first link. When the page is itself a
   * PDF or an EPUB, it comes first.
   *
   * @returns {DocumentLink[]}
   */
  scan () {
    const anchors = [...this.#document.querySelectorAll('a[href]')]
    const links = [this.#pageLink(), ...anchors.map((anchor) => this.#anchorLink(anchor))]
      .filter((link) => link !== null)
    const firstLinkByUrl = links.reduce(
      (byUrl, link) => byUrl.has(link.url) ? byUrl : byUrl.set(link.url, link),
      new Map()
    )

    return [...firstLinkByUrl.values()]
  }

  /**
   * The page itself, when the tab shows a PDF or an EPUB.
   *
   * @returns {DocumentLink | null}
   */
  #pageLink () {
    const url = this.#webUrl(this.#document.URL)
    if (url === null) return null

    const format = this.#formatOfMediaType(this.#document.contentType) ?? this.#formatOfFileName(url.pathname)
    if (format === null) return null

    const text = this.#collapsedWhitespace(this.#document.title) || this.#fileName(url)
    return new DocumentLink({ url: url.href, format, text })
  }

  /**
   * The document an `<a href>` points to, or null when it is not a document link.
   *
   * @param {HTMLAnchorElement} anchor
   * @returns {DocumentLink | null}
   */
  #anchorLink (anchor) {
    const url = this.#webUrl(anchor.getAttribute('href'))
    if (url === null) return null

    const format = this.#formatOfFileName(url.pathname) ??
      this.#formatOfMediaType(anchor.getAttribute('type')) ??
      this.#formatOfFileName(anchor.getAttribute('download'))
    if (format === null) return null

    return new DocumentLink({ url: url.href, format, text: this.#anchorText(anchor, url) })
  }

  /**
   * Resolves an address against the page's base URL (so relative links and
   * `<base href>` work) and drops its hash.
   *
   * @param {string} address
   * @returns {URL | null} null when it is not an http(s) URL
   */
  #webUrl (address) {
    if (!URL.canParse(address, this.#document.baseURI)) return null

    const url = new URL(address, this.#document.baseURI)
    if (!WEB_PROTOCOLS.includes(url.protocol)) return null

    url.hash = ''
    return url
  }

  /**
   * The format a file name or URL path's extension names, ignoring case.
   *
   * @param {string | null} fileName
   * @returns {import('./document_link.js').DocumentFormat | null}
   */
  #formatOfFileName (fileName) {
    const lastSegment = (fileName ?? '').split('/').at(-1)
    if (!lastSegment.includes('.')) return null

    const extension = lastSegment.split('.').at(-1).toLowerCase()
    return FORMATS_BY_EXTENSION[extension] ?? null
  }

  /**
   * The format a media type names, ignoring case and parameters (`; charset=…`).
   *
   * @param {string | null} mediaType
   * @returns {import('./document_link.js').DocumentFormat | null}
   */
  #formatOfMediaType (mediaType) {
    const essence = (mediaType ?? '').split(';')[0].trim().toLowerCase()
    return FORMATS_BY_MEDIA_TYPE[essence] ?? null
  }

  /**
   * What the reader sees for a link: its text, else (an icon link) its
   * `aria-label` or `title`, else the file name from its URL.
   *
   * @param {HTMLAnchorElement} anchor
   * @param {URL} url
   * @returns {string}
   */
  #anchorText (anchor, url) {
    return this.#collapsedWhitespace(anchor.textContent) ||
      this.#collapsedWhitespace(anchor.getAttribute('aria-label')) ||
      this.#collapsedWhitespace(anchor.getAttribute('title')) ||
      this.#fileName(url)
  }

  /**
   * @param {string | null} text
   * @returns {string}
   */
  #collapsedWhitespace (text) {
    return (text ?? '').replace(/\s+/g, ' ').trim()
  }

  /**
   * The last segment of a URL's path, decoded, or its host when the path has none.
   *
   * @param {URL} url
   * @returns {string}
   */
  #fileName (url) {
    const segment = url.pathname.split('/').at(-1)
    if (!segment) return url.hostname

    try {
      return decodeURIComponent(segment)
    } catch {
      // A malformed escape (`%E0`) is still a readable name as written.
      return segment
    }
  }
}
