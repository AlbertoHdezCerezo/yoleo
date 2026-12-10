import { Release } from '../../../../landing_page/bitacora/build/release.js'

const text = `---
version: 1.0.0
date: 2026-12-08
title: First public version
highlights:
  - Two-click downloads from any page
  - A folder per website
---

The *notes*.
`

const release = () => Release.parse(text, { file: 'releases/1.0.0.md' })

describe('Release', () => {
  describe('.parse', () => {
    test('reads the version, the date, the title and the highlights from the header', () => {
      expect(release()).toMatchObject({
        version: '1.0.0',
        date: '2026-12-08',
        title: 'First public version',
        highlights: ['Two-click downloads from any page', 'A folder per website']
      })
    })

    test('refuses a header without highlights', () => {
      expect(() => Release.parse(text.replace(/highlights:[\s\S]*?---/, '---'), { file: 'releases/1.0.0.md' }))
        .toThrow(expect.objectContaining({ name: 'FrontMatterError', field: 'highlights' }))
    })
  })

  describe('#id', () => {
    test('names the release\'s part of the index by its version', () => {
      expect(release().id).toBe('release-1.0.0')
    })
  })

  describe('#path', () => {
    test('is its part of the Bitácora\'s index', () => {
      expect(release().path).toBe('bitacora/#release-1.0.0')
    })
  })

  describe('#html', () => {
    test('is the notes rendered from Markdown', () => {
      expect(release().html).toBe('<p>The <em>notes</em>.</p>\n')
    })
  })

  describe('#toJSON', () => {
    test('holds what the index renders, the notes as HTML', () => {
      expect(Object.keys(JSON.parse(JSON.stringify(release()))).sort()).toEqual(['date', 'highlights', 'html', 'id', 'title', 'version'])
    })
  })
})
