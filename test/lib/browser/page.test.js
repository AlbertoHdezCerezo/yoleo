/**
 * @jest-environment jsdom
 */
import { Page } from '../../../src/lib/browser/index.js'

const snapshot = (overrides = {}) => ({
  html: '<html><head></head><body><a href="papers/first-fixture.pdf">First paper</a></body></html>',
  url: 'https://site.example/reading/list',
  baseUrl: 'https://site.example/reading/',
  contentType: 'text/html',
  ...overrides
})

describe('Page', () => {
  describe('.fromSnapshot', () => {
    test("holds a copy of the page, with the page's address and media type", () => {
      const page = Page.fromSnapshot(snapshot())

      expect(page.document.querySelector('a').textContent).toBe('First paper')
      expect(page).toMatchObject({ url: 'https://site.example/reading/list', contentType: 'text/html' })
    })

    test("resolves the page's relative links against the page, not against YoLeo", () => {
      const page = Page.fromSnapshot(snapshot())

      expect(page.document.querySelector('a').href).toBe('https://site.example/reading/papers/first-fixture.pdf')
    })

    test("runs none of the page's scripts", () => {
      Page.fromSnapshot(snapshot({ html: '<script>window.pageScriptRan = true</script>' }))

      expect(window.pageScriptRan).toBeUndefined()
    })
  })

  describe('#links', () => {
    test('is its document links, in page order', () => {
      const page = Page.fromSnapshot(snapshot())

      expect(page.links().map(link => link.toObject())).toEqual([
        { url: 'https://site.example/reading/papers/first-fixture.pdf', format: 'pdf', text: 'First paper' }
      ])
    })

    test("lists the page first when it is itself a document, from the page's own address and media type", () => {
      const page = Page.fromSnapshot(snapshot({ url: 'https://site.example/viewer?id=7', contentType: 'application/pdf' }))

      expect(page.links().map(link => [link.url, link.format])).toEqual([
        ['https://site.example/viewer?id=7', 'pdf'],
        ['https://site.example/reading/papers/first-fixture.pdf', 'pdf']
      ])
    })
  })
})
