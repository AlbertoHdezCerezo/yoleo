/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import * as Ui from '../../../src/lib/ui_framework/components/index.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import * as Webpage from '../../../landing_page/components/index.js'
import { PostSummaryComponent } from '../../../landing_page/components/post_summary_component.js'

const post = {
  slug: 'why-yoleo-exists',
  path: 'bitacora/why-yoleo-exists/',
  title: 'Why YoLeo exists',
  date: '2026-12-01',
  lede: 'How a small annoyance became a browser extension.',
  tags: ['story', 'privacy'],
  html: '<p>Body.</p>',
  sections: [],
  readingMinutes: 5
}

beforeAll(() => register(new Application(), { Ui, Webpage }))
afterEach(() => document.body.replaceChildren())

const draw = (values) => {
  const container = document.createElement('div')
  document.body.append(container)
  render(PostSummaryComponent.render({ values }), container)
  return container.querySelector('article')
}

describe('PostSummary', () => {
  describe('.render', () => {
    test('shows the date written out and the reading time', () => {
      const time = draw({ post }).querySelector('time')

      expect(time.getAttribute('datetime')).toBe('2026-12-01')
      expect(time.textContent).toBe('1 December 2026')
      expect(time.parentElement.textContent).toContain('5 min read')
    })

    test('titles it at the level given, leading to the post\'s page', () => {
      const heading = draw({ post, level: 2 }).querySelector('h2')

      expect(heading.querySelector('a').getAttribute('href')).toBe('/bitacora/why-yoleo-exists/')
      expect(heading.textContent.trim()).toBe('Why YoLeo exists')
    })

    test('lists its tags, each leading to its page', () => {
      const links = [...draw({ post }).querySelectorAll('ul[aria-label="Tags"] a')]

      expect(links.map((link) => link.getAttribute('href'))).toEqual(['/bitacora/tags/story/', '/bitacora/tags/privacy/'])
    })
  })
})
