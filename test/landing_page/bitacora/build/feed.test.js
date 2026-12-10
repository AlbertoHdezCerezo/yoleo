import { Bitacora } from '../../../../landing_page/bitacora/build/bitacora.js'
import { Feed } from '../../../../landing_page/bitacora/build/feed.js'
import { Post } from '../../../../landing_page/bitacora/build/post.js'
import { Release } from '../../../../landing_page/bitacora/build/release.js'

const SITE_URL = 'https://example.com/yoleo/'

const feed = () => new Feed({
  siteUrl: SITE_URL,
  bitacora: new Bitacora({
    posts: [new Post({ slug: 'why', title: 'Why <YoLeo> & more', date: '2026-12-01', lede: 'Because.', tags: ['story'], body: '' })],
    releases: [
      new Release({ version: '1.0.0', title: 'First public version', date: '2026-12-08', highlights: ['One', 'Two'], body: '' }),
      new Release({ version: '0.9.0', title: 'Beta', date: '2026-11-17', highlights: ['Zero'], body: '' })
    ]
  })
})

describe('Feed', () => {
  describe('#items', () => {
    test('is the posts and the releases, newest first, each with its absolute address', () => {
      expect(feed().items.map(({ title, link }) => [title, link])).toEqual([
        ['YoLeo 1.0.0: First public version', 'https://example.com/yoleo/bitacora/#release-1.0.0'],
        ['Why <YoLeo> & more', 'https://example.com/yoleo/bitacora/why/'],
        ['YoLeo 0.9.0: Beta', 'https://example.com/yoleo/bitacora/#release-0.9.0']
      ])
    })
  })

  describe('#xml', () => {
    test('is an RSS 2.0 channel with an item per entry, its text escaped', () => {
      const xml = feed().xml

      expect(xml).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>\n<rss version="2.0">/)
      expect(xml).toContain('<title>Why &#60;YoLeo&#62; &#38; more</title>')
      expect(xml).toContain('<pubDate>Tue, 01 Dec 2026 00:00:00 GMT</pubDate>')
      expect(xml).toContain('<link>https://example.com/yoleo/bitacora/</link>')
      expect(xml.match(/<item>/g)).toHaveLength(3)
    })
  })
})
