/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import * as Ui from '../../../src/lib/ui_framework/components/index.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import * as Webpage from '../../../landing_page/components/index.js'
import { BitacoraComponent } from '../../../landing_page/components/bitacora_component.js'

const posts = [{
  slug: 'why-yoleo-exists',
  path: 'bitacora/why-yoleo-exists/',
  title: 'Why YoLeo exists',
  date: '2026-12-01',
  lede: 'How a small annoyance became a browser extension.',
  tags: ['story'],
  html: '',
  sections: [],
  readingMinutes: 5
}]
const releases = [{ version: '1.0.0', id: 'release-1.0.0', title: 'First public version', date: '2026-12-08', highlights: ['A folder per website'], html: '' }]

beforeAll(() => register(new Application(), { Ui, Webpage }))
afterEach(() => document.body.replaceChildren())

const draw = () => {
  const container = document.createElement('div')
  document.body.append(container)
  render(BitacoraComponent.render({ id: 'bitacora', values: { posts, releases } }), container)
  return container.querySelector('section')
}

describe('Bitacora', () => {
  describe('.render', () => {
    test('is a section named by its h2, with a button that opens the Bitácora', () => {
      const element = draw()

      expect(element.getAttribute('aria-labelledby')).toBe('bitacora-title')
      expect(element.querySelector('#bitacora-title').tagName).toBe('H2')
      expect(element.querySelector('a[href="/bitacora/"]').textContent.trim()).toBe('Open the Bitácora')
    })

    test('shows the releases beside the posts, each column leading to all of them', () => {
      const element = draw()

      expect([...element.querySelectorAll('h3')].map((heading) => heading.textContent.trim())).toEqual(['Releases', 'Posts'])
      expect(element.querySelector('a[href="/bitacora/#releases"]').textContent.trim()).toBe('All releases')
      expect(element.querySelector('a[href="/bitacora/#posts"]').textContent.trim()).toBe('All posts')
      expect([...element.querySelectorAll('h4')].map((heading) => heading.textContent.trim())).toEqual(['YoLeo 1.0.0', 'Why YoLeo exists'])
    })
  })
})
