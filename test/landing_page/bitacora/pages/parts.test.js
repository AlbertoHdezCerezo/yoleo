/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import * as Ui from '../../../../src/lib/ui_framework/components/index.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import * as Webpage from '../../../../landing_page/components/index.js'
import { dateline, markdown, postSummary, tagLinks } from '../../../../landing_page/bitacora/pages/parts.js'

const post = {
  slug: 'why-yoleo-exists',
  path: 'bitacora/why-yoleo-exists/',
  title: 'Why YoLeo exists',
  date: '2026-12-01',
  lede: 'How a small annoyance became a browser extension.',
  tags: ['story', 'privacy'],
  html: '<h2>Two clicks</h2><p>Where you found it.</p>'
}

const rendered = (template) => {
  const container = document.createElement('div')
  document.body.append(container)
  render(template, container)
  return container
}

beforeAll(() => register(new Application(), { Ui, Webpage }))
afterEach(() => document.body.replaceChildren())

describe('dateline', () => {
  test('writes the date out in a time element that holds it as written', () => {
    const time = rendered(dateline('2026-12-01')).querySelector('time')

    expect(time.getAttribute('datetime')).toBe('2026-12-01')
    expect(time.textContent.trim()).toBe('1 December 2026')
  })
})

describe('tagLinks', () => {
  test('links each tag, by its name, to its page', () => {
    const links = [...rendered(tagLinks(['story', 'privacy'])).querySelectorAll('li a')]

    expect(links.map((link) => [link.textContent.trim(), link.getAttribute('href')])).toEqual([
      ['Story', '/bitacora/tags/story/'],
      ['Privacy', '/bitacora/tags/privacy/']
    ])
  })
})

describe('postSummary', () => {
  test('heads the summary with the title, leading to the post\'s page, at the heading given', () => {
    const heading = rendered(postSummary(post, 'h2')).querySelector('article > h2')

    expect(heading.textContent.trim()).toBe('Why YoLeo exists')
    expect(heading.querySelector('a').getAttribute('href')).toBe('/bitacora/why-yoleo-exists/')
  })

  test('shows the lede and the tags', () => {
    const article = rendered(postSummary(post, 'h3')).querySelector('article')

    expect(article.querySelector('p').textContent.trim()).toBe(post.lede)
    expect(article.querySelectorAll('ul[aria-label="Tags"] a')).toHaveLength(2)
  })
})

describe('markdown', () => {
  test('places the rendered HTML inside a MarkdownContent', () => {
    const content = rendered(markdown(post.html)).firstElementChild

    expect(content.dataset.controller).toBe('yo-webpage--markdown-content')
    expect(content.querySelector('h2').textContent).toBe('Two clicks')
  })
})
