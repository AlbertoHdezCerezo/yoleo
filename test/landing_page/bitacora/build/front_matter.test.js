import { FrontMatterError } from '../../../../landing_page/bitacora/build/errors.js'
import { FrontMatter } from '../../../../landing_page/bitacora/build/front_matter.js'

const text = `---
title: Why YoLeo exists
date: 2026-12-01
tags:
  - story
  - privacy
---

The **body**.
`

const parse = (content) => FrontMatter.parse(content, { file: 'posts/why-yoleo-exists.md' })

describe('FrontMatter', () => {
  describe('.parse', () => {
    test('reads the header and the body after it', () => {
      const file = parse(text)

      expect(file.text('title')).toBe('Why YoLeo exists')
      expect(file.list('tags')).toEqual(['story', 'privacy'])
      expect(file.body).toBe('The **body**.')
    })

    test('reads files with Windows line endings', () => {
      expect(parse(text.replace(/\n/g, '\r\n')).text('title')).toBe('Why YoLeo exists')
    })

    test('refuses a file without a header', () => {
      expect(() => parse('# Just Markdown')).toThrow(FrontMatterError)
    })

    test('refuses a header line that is neither a field nor an item of a list', () => {
      expect(() => parse('---\ntitle: A title\njust words\n---\nBody')).toThrow(expect.objectContaining({ name: 'FrontMatterError', line: 'just words' }))
    })

    test('refuses a list item under a field that has a value', () => {
      expect(() => parse('---\ntitle: A title\n  - story\n---\nBody')).toThrow(FrontMatterError)
    })
  })

  describe('#text', () => {
    test('refuses a missing field, naming it', () => {
      expect(() => parse(text).text('lede')).toThrow(expect.objectContaining({ name: 'FrontMatterError', field: 'lede' }))
    })

    test('refuses a list', () => {
      expect(() => parse(text).text('tags')).toThrow(FrontMatterError)
    })
  })

  describe('#date', () => {
    test('returns the date as written', () => {
      expect(parse(text).date('date')).toBe('2026-12-01')
    })

    test.each(['1 December 2026', '2026-13-45'])('refuses %s', (date) => {
      expect(() => parse(text.replace('2026-12-01', date)).date('date')).toThrow(FrontMatterError)
    })
  })

  describe('#list', () => {
    test('refuses an empty list', () => {
      expect(() => parse('---\ntags:\n---\nBody').list('tags')).toThrow(expect.objectContaining({ field: 'tags' }))
    })

    test('refuses a text', () => {
      expect(() => parse(text).list('title')).toThrow(FrontMatterError)
    })
  })
})
