/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { html, render } from 'lit-html'
import * as Ui from '../../../src/lib/ui_framework/components/index.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import * as Webpage from '../../../landing_page/components/index.js'
import { PageComponent } from '../../../landing_page/components/page_component.js'
import { STORES } from '../../../landing_page/lib/stores.js'

const INDEPENDENCE = 'Independent project. YoLeo is not made by, endorsed by or affiliated with reMarkable AS.'

const words = (element) => element.textContent.replace(/\s+/g, ' ').trim()

// a fresh element each time: lit keeps what it rendered into an element, so rendering into the cleared body again would not draw it
const renderLayout = (content) => {
  const page = document.createElement('div')
  document.body.append(page)
  render(PageComponent.render({ slots: { default: content } }), page)
  return page
}

// the components' identifiers, which rendering them needs
beforeAll(() => register(new Application(), { Ui, Webpage }))
afterEach(() => document.body.replaceChildren())

describe('Page', () => {
  describe('.render', () => {
    test('opens with the independence strip, before the header (CP-3)', () => {
      const body = renderLayout(html`<p>A page</p>`)
      const strip = body.querySelector('[role="note"]')

      expect(words(strip)).toBe(INDEPENDENCE)
      expect(body.querySelector('[role="note"], header, main, footer')).toBe(strip)
    })

    test('places the page in the main landmark, between the header and the footer', () => {
      const body = renderLayout(html`<p>A page</p>`)

      expect(words(body.querySelector('main'))).toBe('A page')
      expect([...body.querySelectorAll('header, main, footer')].map(element => element.localName)).toEqual(['header', 'main', 'footer'])
    })

    test('links each store from the store band, which the install link leads to', () => {
      const body = renderLayout()
      const band = body.querySelector('#install')

      expect([...band.querySelectorAll('a')].map(link => [words(link), link.getAttribute('href')]))
        .toEqual(STORES.map(store => [store.name, store.href]))
      expect(body.querySelector('header a[href="#install"]')).not.toBeNull()
    })

    test('says in the footer that YoLeo is not affiliated with reMarkable AS (CP-3)', () => {
      const body = renderLayout()

      expect(words(body.querySelector('footer'))).toContain('not affiliated with reMarkable AS')
    })
  })
})
