/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import * as Ui from '../../../../src/lib/ui_framework/components/index.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import * as Webpage from '../../../../landing_page/components/index.js'
import { postPage } from '../../../../landing_page/bitacora/pages/post_page.js'

const post = {
  slug: 'why-yoleo-exists',
  path: 'bitacora/why-yoleo-exists/',
  title: 'Why YoLeo exists',
  date: '2026-12-01',
  lede: 'How a small annoyance became a browser extension.',
  tags: ['story', 'privacy'],
  html: '<h2 id="two-clicks">Two clicks</h2><p>Where you found it.</p>',
  sections: [{ id: 'two-clicks', title: 'Two clicks' }],
  readingMinutes: 5
}
const older = { ...post, slug: 'hello', path: 'bitacora/hello/', title: 'Hello' }

beforeAll(() => register(new Application(), { Ui, Webpage }))
afterEach(() => document.body.replaceChildren())

const draw = (data) => {
  const container = document.createElement('div')
  document.body.append(container)
  render(postPage(data), container)
  return container
}

describe('postPage', () => {
  test('titles the page with the post, under its reading time, and leads back to the Bitácora', () => {
    const page = draw({ post, newer: null, older: null })

    const title = page.querySelector('h1')
    expect(title.querySelector('span').textContent.trim()).toBe('Post · 5 min read')
    expect(title.textContent).toContain('Why YoLeo exists')
    expect(page.querySelector('a[href="/bitacora/"]').textContent.trim()).toBe('The Bitácora')
  })

  test('shows its body, with an "On this page" navigation of its parts', () => {
    const page = draw({ post, newer: null, older: null })

    expect(page.querySelector('article #two-clicks').textContent).toBe('Two clicks')
    expect(page.querySelector('nav[aria-label="On this page"] a').getAttribute('href')).toBe('#two-clicks')
  })

  test('leaves the navigation out for a post without parts', () => {
    expect(draw({ post: { ...post, sections: [] }, newer: null, older: null }).querySelector('nav[aria-label="On this page"]')).toBeNull()
  })

  test('leads to the posts before and after it, where there are any', () => {
    const page = draw({ post, newer: null, older })

    const links = [...page.querySelectorAll('nav[aria-label="More posts"] a')]
    expect(links.map((link) => [link.textContent.replace(/\s+/g, ' ').trim(), link.getAttribute('href')])).toEqual([['Older Hello', '/bitacora/hello/']])
  })

  test('leaves those links out when there is no other post', () => {
    expect(draw({ post, newer: null, older: null }).querySelector('nav[aria-label="More posts"]')).toBeNull()
  })
})
