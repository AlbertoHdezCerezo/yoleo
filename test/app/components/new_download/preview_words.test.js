/**
 * @jest-environment jsdom
 */

import { Application } from '@hotwired/stimulus'
import * as Components from '../../../../src/app/components/index.js'
import { PreviewWords } from '../../../../src/app/components/new_download/preview_words.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'

const MEGABYTE = 1_000_000
const CHECKS = {
  unreadable: { kind: 'unreadable', status: 404 },
  offline: { kind: 'offline', site: 'journal.example' },
  webPage: { kind: 'webPage' },
  unsupportedFormat: { kind: 'unsupportedFormat', format: 'doc' },
  overSizeLimit: { kind: 'overSizeLimit', size: 48 * MEGABYTE, limit: 20 * MEGABYTE, site: 'books.example' },
  overCloudLimit: { kind: 'overCloudLimit', size: 140 * MEGABYTE, limit: 100 * MEGABYTE },
  sentBefore: { kind: 'sentBefore', sentAt: '2026-11-12T10:00:00.000Z', folderPath: '/Cooking' },
  plainHttp: { kind: 'plainHttp' }
}
const BLOCKING = ['unreadable', 'offline', 'webPage', 'unsupportedFormat']
const OTHERS = ['overSizeLimit', 'overCloudLimit', 'sentBefore', 'plainHttp']

const previewWith = (record = {}) => ({
  url: 'https://arxiv.org/pdf/1706.03762v7',
  site: 'arxiv.org',
  format: 'pdf',
  title: 'Attention Is All You Need',
  fileName: '1706.03762v7.pdf',
  author: null,
  size: 2_215_244,
  pages: 15,
  name: 'Attention Is All You Need',
  folderPath: '/YoLeo',
  checks: [],
  ...record
})
// the view's action, as its template binds it
const wordsOf = record => new PreviewWords(previewWith(record), {
  locale: 'en',
  openConfigurations: { identifier: 'yo-surfaces--popup--sections--new-download-section', method: 'openConfigurations' }
})

describe('PreviewWords', () => {
  // "Change it in Configurations" is a Link, which renders once registered
  beforeAll(() => register(new Application(document.createElement('div')), Components))

  describe('#facts', () => {
    test('are the format, the size and the page count, in that order', () => {
      expect(wordsOf().facts).toEqual(['PDF', '2.2 MB', '15 pages'])
    })

    test('count one page in the singular', () => {
      expect(wordsOf({ pages: 1 }).facts.at(-1)).toBe('1 page')
    })

    test('leave out what isn’t known', () => {
      expect(wordsOf({ format: null, size: null, pages: null }).facts).toEqual([])
    })
  })

  describe('#checks', () => {
    test('give one DownloadCheck per check, in the preview’s order, each with a title and a sentence', () => {
      const checks = wordsOf({ checks: [CHECKS.plainHttp, CHECKS.sentBefore, CHECKS.overSizeLimit] }).checks

      expect(checks).toHaveLength(3)
      checks.forEach(({ slots }) => {
        expect(slots.title).toEqual(expect.any(String))
        expect(slots.default).toBeTruthy()
      })
    })

    test.each(BLOCKING)('give %s the danger tone', (kind) => {
      expect(wordsOf({ checks: [CHECKS[kind]] }).checks[0].tone).toBe('danger')
    })

    test.each(OTHERS)('give %s the attention tone', (kind) => {
      expect(wordsOf({ checks: [CHECKS[kind]] }).checks[0].tone).toBe('attention')
    })

    test('give a kind they don’t know the attention tone, never another kind’s words', () => {
      const [check] = wordsOf({ checks: [{ kind: 'somethingNew' }, CHECKS.plainHttp] }).checks

      expect(check.tone).toBe('attention')
      expect(check.slots.title).not.toBe(wordsOf({ checks: [CHECKS.plainHttp] }).checks[0].slots.title)
    })

    test('give each kind a title of its own', () => {
      const titles = wordsOf({ checks: Object.values(CHECKS) }).checks.map(({ slots }) => slots.title)

      expect(new Set(titles).size).toBe(Object.keys(CHECKS).length)
    })
  })

  describe('#blocking', () => {
    test.each(BLOCKING)('is true with %s', (kind) => {
      expect(wordsOf({ checks: [CHECKS.plainHttp, CHECKS[kind]] }).blocking).toBe(true)
    })

    test.each(OTHERS)('is false with %s alone', (kind) => {
      expect(wordsOf({ checks: [CHECKS[kind]] }).blocking).toBe(false)
    })
  })

  describe('#submitLabel', () => {
    test('changes after sentBefore', () => {
      expect(wordsOf({ checks: [CHECKS.sentBefore] }).submitLabel).not.toBe(wordsOf().submitLabel)
    })

    test('stays the same with the other checks', () => {
      expect(wordsOf({ checks: [CHECKS.plainHttp] }).submitLabel).toBe(wordsOf().submitLabel)
    })
  })
})
