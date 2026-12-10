/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import * as Ui from '../../../../src/lib/ui_framework/components/index.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import * as Webpage from '../../../../landing_page/components/index.js'
import { tagPage } from '../../../../landing_page/bitacora/pages/tag_page.js'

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

beforeAll(() => register(new Application(), { Ui, Webpage }))
afterEach(() => document.body.replaceChildren())

const draw = (data) => {
  const container = document.createElement('div')
  document.body.append(container)
  render(tagPage(data), container)
  return container
}

describe('tagPage', () => {
  test('titles the page with the tag, and says how many posts carry it', () => {
    const page = draw({ tag: { id: 'story', name: 'Story' }, posts: [post], tags: [] })

    expect(page.querySelector('h1').textContent).toContain('Story')
    expect(page.textContent).toContain('1 post tagged Story, newest first.')
  })

  test('lists its posts, then every tag in use', () => {
    const page = draw({ tag: { id: 'story', name: 'Story' }, posts: [post], tags: [{ id: 'story', name: 'Story', count: 1 }, { id: 'privacy', name: 'Privacy', count: 2 }] })

    expect(page.querySelector('#posts').parentElement.querySelector('a[href="/bitacora/why-yoleo-exists/"]')).not.toBeNull()
    expect([...page.querySelector('#tags').parentElement.querySelectorAll('a')].map((link) => link.getAttribute('href')))
      .toEqual(['/bitacora/tags/story/', '/bitacora/tags/privacy/'])
  })
})
