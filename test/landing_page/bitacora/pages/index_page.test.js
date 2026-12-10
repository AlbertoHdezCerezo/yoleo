/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import * as Ui from '../../../../src/lib/ui_framework/components/index.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import * as Webpage from '../../../../landing_page/components/index.js'
import { indexPage } from '../../../../landing_page/bitacora/pages/index_page.js'

const post = {
  slug: 'why-yoleo-exists',
  path: 'bitacora/why-yoleo-exists/',
  title: 'Why YoLeo exists',
  date: '2026-12-01',
  lede: 'How a small annoyance became a browser extension.',
  tags: ['story'],
  html: '',
  sections: [],
  readingMinutes: 5
}
const release = { version: '1.0.0', id: 'release-1.0.0', title: 'First public version', date: '2026-12-08', highlights: ['A folder per website'], html: '<p>Notes.</p>' }

beforeAll(() => register(new Application(), { Ui, Webpage }))
afterEach(() => document.body.replaceChildren())

const draw = (data) => {
  const container = document.createElement('div')
  document.body.append(container)
  render(indexPage(data), container)
  return container
}

describe('indexPage', () => {
  test('titles the page, then shows its releases with their notes, its posts and its tags with their counts', () => {
    const page = draw({ posts: [post], releases: [release], tags: [{ id: 'story', name: 'Story', count: 1 }] })

    expect(page.querySelector('h1').textContent).toContain('The Bitácora')
    expect([...page.querySelectorAll('h2[id]')].map(({ id }) => id)).toEqual(['releases', 'posts', 'tags'])
    expect(page.querySelector('#release-1\\.0\\.0').textContent).toContain('Notes.')
    expect(page.querySelector('a[href="/bitacora/why-yoleo-exists/"]')).not.toBeNull()
    expect(page.querySelector('#tags').parentElement.querySelector('a[href="/bitacora/tags/story/"]').textContent).toContain('1')
  })

  test('leads to each part from its section navigation, leaving out the empty ones', () => {
    const page = draw({ posts: [post], releases: [], tags: [{ id: 'story', name: 'Story', count: 1 }] })

    const links = [...page.querySelector('nav[aria-label="Bitácora"]').querySelectorAll('a')]
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['#posts', '#tags'])
    expect(page.querySelector('#releases')).toBeNull()
  })

  test('leads to the feed', () => {
    expect(draw({ posts: [post], releases: [release], tags: [] }).querySelector('a[href="/feed.xml"]')).not.toBeNull()
  })
})
