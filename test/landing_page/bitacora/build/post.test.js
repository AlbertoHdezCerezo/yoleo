import { Post } from '../../../../landing_page/bitacora/build/post.js'
import { TAGS } from '../../../../landing_page/bitacora/tags.js'

const text = (tags = '  - story') => `---
title: Why YoLeo exists
date: 2026-12-01
lede: How a small annoyance became a browser extension.
tags:
${tags}
---

## Two clicks

Where you *found* it.
`

describe('Post', () => {
  describe('constructor', () => {
    test('refuses a tag that is not in TAGS, naming it', () => {
      expect(() => Post.parse(text('  - stroy'), { slug: 'why-yoleo-exists' }))
        .toThrow(expect.objectContaining({ name: 'UnknownTagError', tag: 'stroy', file: 'posts/why-yoleo-exists.md' }))
    })

    test('accepts every tag in TAGS', () => {
      const tags = TAGS.map(({ id }) => `  - ${id}`).join('\n')

      expect(Post.parse(text(tags), { slug: 'why-yoleo-exists' }).tags).toEqual(TAGS.map(({ id }) => id))
    })
  })

  describe('.parse', () => {
    test('reads the title, the date, the lede and the tags from the header', () => {
      const post = Post.parse(text(), { slug: 'why-yoleo-exists' })

      expect(post).toMatchObject({ slug: 'why-yoleo-exists', title: 'Why YoLeo exists', date: '2026-12-01', tags: ['story'] })
      expect(post.lede).toBe('How a small annoyance became a browser extension.')
    })

    test('refuses a header without its lede', () => {
      expect(() => Post.parse(text().replace(/^lede:.*\n/m, ''), { slug: 'why-yoleo-exists' }))
        .toThrow(expect.objectContaining({ name: 'FrontMatterError', field: 'lede' }))
    })
  })

  describe('#path', () => {
    test('is the post\'s page under bitacora/', () => {
      expect(Post.parse(text(), { slug: 'why-yoleo-exists' }).path).toBe('bitacora/why-yoleo-exists/')
    })
  })

  describe('#html', () => {
    test('is the body rendered from Markdown', () => {
      expect(Post.parse(text(), { slug: 'why-yoleo-exists' }).html).toBe('<h2 id="two-clicks">Two clicks</h2>\n<p>Where you <em>found</em> it.</p>\n')
    })
  })

  describe('#toJSON', () => {
    test('holds what the pages render, the body as HTML', () => {
      const json = JSON.parse(JSON.stringify(Post.parse(text(), { slug: 'why-yoleo-exists' })))

      expect(Object.keys(json).sort()).toEqual(['date', 'html', 'lede', 'path', 'readingMinutes', 'sections', 'slug', 'tags', 'title'])
      expect(json.sections).toEqual([{ id: 'two-clicks', title: 'Two clicks' }])
    })
  })
})
