/**
 * @jest-environment jsdom
 * @jest-environment-options {"url": "https://example.com/reading/list.html"}
 */
import { readFileSync } from 'node:fs'
import { DocumentDomScanner, DocumentLink } from '../../../src/lib/link_scraper/index.js'

const READING_LIST_PATH = '/reading/list.html'

/**
 * Parses a fixture page as if the tab showed it at the current URL.
 *
 * @param {string} fixture a file name in test/fixtures/link_scraper
 * @returns {Document}
 */
function pageFrom (fixture) {
  const html = readFileSync(new URL(`../../fixtures/link_scraper/${fixture}`, import.meta.url), 'utf8')
  return new window.DOMParser().parseFromString(html, 'text/html')
}

/**
 * @param {string} fixture a file name in test/fixtures/link_scraper
 * @returns {DocumentLink[]}
 */
function scan (fixture) {
  return new DocumentDomScanner(pageFrom(fixture)).scan()
}

/**
 * @param {DocumentLink[]} links
 * @returns {string[]}
 */
function urlsOf (links) {
  return links.map((link) => link.url)
}

describe('DocumentDomScanner', () => {
  afterEach(() => {
    window.history.replaceState(null, '', READING_LIST_PATH)
  })

  describe('#scan', () => {
    it('returns DocumentLinks', () => {
      const [link] = scan('formats.html')

      expect(link).toBeInstanceOf(DocumentLink)
      expect(link.toObject()).toEqual({
        url: 'https://example.com/papers/attention.pdf',
        format: 'pdf',
        text: 'Attention'
      })
    })

    it('finds PDF and EPUB links by extension, in any case, with a query or a hash', () => {
      const links = scan('formats.html')

      expect(links.slice(0, 4).map((link) => [link.url, link.format])).toEqual([
        ['https://example.com/papers/attention.pdf', 'pdf'],
        ['https://example.com/papers/RESNET.PDF', 'pdf'],
        ['https://example.com/papers/bert.pdf?download=1', 'pdf'],
        ['https://example.com/books/dune.Epub', 'epub']
      ])
    })

    it('finds links by their type attribute when the path has no document extension', () => {
      const links = scan('formats.html')

      expect(links.slice(4, 6).map((link) => [link.url, link.format])).toEqual([
        ['https://example.com/files/1234', 'pdf'],
        ['https://example.com/files/5678', 'epub']
      ])
    })

    it('finds links by the extension of their download attribute', () => {
      const links = scan('formats.html')

      expect([links[6].url, links[6].format]).toEqual(['https://example.com/get?id=9', 'pdf'])
    })

    it('skips links to other formats and links with none', () => {
      const urls = urlsOf(scan('formats.html'))

      expect(urls).toHaveLength(7)
      expect(urls).not.toContain('https://example.com/about.html')
      expect(urls).not.toContain('https://example.com/images/cover.png')
      expect(urls).not.toContain('https://example.com/files/4321')
      expect(urls).not.toContain('https://example.com/pdf')
    })

    it('resolves relative links against the page', () => {
      expect(urlsOf(scan('relative_links.html'))).toEqual([
        'https://example.com/reading/attention.pdf',
        'https://example.com/books/dune.epub',
        'https://example.com/papers/bert.pdf',
        'https://cdn.example.org/papers/gpt.pdf'
      ])
    })

    it('resolves relative links against a <base href>', () => {
      expect(urlsOf(scan('base_tag.html'))).toEqual([
        'https://cdn.example.org/library/attention.pdf',
        'https://cdn.example.org/papers/bert.pdf'
      ])
    })

    it('skips links that are not http or https, and keeps plain http', () => {
      expect(urlsOf(scan('schemes.html'))).toEqual([
        'http://example.org/papers/plain.pdf',
        'https://example.com/papers/secure.pdf'
      ])
    })

    it('lists each URL once, without its hash, in page order and with the text of its first link', () => {
      expect(scan('duplicates.html').map((link) => [link.url, link.text])).toEqual([
        ['https://example.com/papers/attention.pdf', 'Attention is all you need'],
        ['https://example.com/books/dune.epub', 'Dune'],
        ['https://example.com/papers/bert.pdf', 'BERT']
      ])
    })

    it('lists the page first when its URL names a PDF', () => {
      window.history.replaceState(null, '', '/papers/attention.pdf#page=2')

      expect(scan('pdf_viewer.html').map((link) => link.toObject())).toEqual([
        { url: 'https://example.com/papers/attention.pdf', format: 'pdf', text: 'attention.pdf' },
        { url: 'https://example.com/papers/bert.pdf', format: 'pdf', text: 'BERT' }
      ])
    })

    it('lists the page first when its content type is a document', () => {
      window.history.replaceState(null, '', '/viewer?id=7')
      const page = pageFrom('pdf_viewer.html')
      // jsdom only parses HTML; a browser reports the PDF's own content type here.
      Object.defineProperty(page, 'contentType', { value: 'application/epub+zip' })

      const [first] = new DocumentDomScanner(page).scan()

      expect([first.url, first.format]).toEqual(['https://example.com/viewer?id=7', 'epub'])
    })

    it('lists the page first from the address and content type it is given, for a copy of a page', () => {
      const copy = pageFrom('pdf_viewer.html')

      const [first] = new DocumentDomScanner(copy, { url: 'https://other.example/viewer?id=7', contentType: 'application/pdf' }).scan()

      expect([first.url, first.format]).toEqual(['https://other.example/viewer?id=7', 'pdf'])
    })

    it('does not list a copy of a page as a document when its given address and content type are a web page\'s', () => {
      window.history.replaceState(null, '', '/papers/attention.pdf')
      const copy = pageFrom('pdf_viewer.html')

      const links = new DocumentDomScanner(copy, { url: 'https://example.com/reading/list.html', contentType: 'text/html' }).scan()

      expect(urlsOf(links)).toEqual(['https://example.com/papers/bert.pdf'])
    })

    it('returns no links for a page without document links', () => {
      expect(scan('no_documents.html')).toEqual([])
    })

    it('reads the page as it is at each call', () => {
      const page = pageFrom('no_documents.html')
      const scanner = new DocumentDomScanner(page)
      scanner.scan()

      const anchor = page.createElement('a')
      anchor.href = '/papers/attention.pdf'
      anchor.textContent = 'Attention'
      page.body.append(anchor)

      expect(urlsOf(scanner.scan())).toEqual(['https://example.com/papers/attention.pdf'])
    })

    describe('the text', () => {
      it('is the link\'s text with whitespace collapsed', () => {
        expect(scan('link_texts.html')[0].text).toBe('Attention is all you need')
      })

      it('is the aria-label of a link with no text', () => {
        expect(scan('link_texts.html')[1].text).toBe('BERT, the paper')
      })

      it('is the title of a link with no text nor aria-label', () => {
        expect(scan('link_texts.html')[2].text).toBe('GPT, the paper')
      })

      it('is the decoded file name of a link with nothing else', () => {
        expect(scan('link_texts.html')[3].text).toBe('deep residual learning.pdf')
      })
    })
  })
})
