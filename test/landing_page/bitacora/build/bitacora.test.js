import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Bitacora } from '../../../../landing_page/bitacora/build/bitacora.js'
import { Post } from '../../../../landing_page/bitacora/build/post.js'
import { Release } from '../../../../landing_page/bitacora/build/release.js'

const post = (slug, date, tags) => new Post({ slug, title: slug, date, lede: `About ${slug}.`, tags, body: 'Body.' })
const release = (version, date) => new Release({ version, title: 'A release', date, highlights: ['One thing'], body: '' })

const bitacora = () => new Bitacora({
  posts: [post('older', '2026-11-01', ['story']), post('newer', '2026-12-01', ['story', 'privacy'])],
  releases: [release('0.9.0', '2026-11-17'), release('1.0.0', '2026-12-08')]
})

describe('Bitacora', () => {
  describe('constructor', () => {
    test('orders the posts and the releases newest first', () => {
      expect(bitacora().posts.map(({ slug }) => slug)).toEqual(['newer', 'older'])
      expect(bitacora().releases.map(({ version }) => version)).toEqual(['1.0.0', '0.9.0'])
    })
  })

  describe('.read', () => {
    let folder

    beforeEach(() => {
      folder = mkdtempSync(join(tmpdir(), 'bitacora-'))
      mkdirSync(join(folder, 'posts'))
      mkdirSync(join(folder, 'releases'))
      writeFileSync(join(folder, 'posts', 'why-yoleo-exists.md'), '---\ntitle: Why\ndate: 2026-12-01\nlede: Because.\ntags:\n  - story\n---\nBody.')
      writeFileSync(join(folder, 'releases', '1.0.0.md'), '---\nversion: 1.0.0\ndate: 2026-12-08\ntitle: First\nhighlights:\n  - One\n---\n')
      writeFileSync(join(folder, 'posts', 'notes.txt'), 'not a post')
    })

    afterEach(() => rmSync(folder, { recursive: true }))

    test('reads every Markdown file in posts/ and releases/', () => {
      const read = Bitacora.read(folder)

      expect(read.posts.map(({ slug }) => slug)).toEqual(['why-yoleo-exists'])
      expect(read.releases.map(({ version }) => version)).toEqual(['1.0.0'])
    })

    test('fails on a post with a tag that is not in TAGS', () => {
      writeFileSync(join(folder, 'posts', 'typo.md'), '---\ntitle: Typo\ndate: 2026-12-02\nlede: Oops.\ntags:\n  - stroy\n---\nBody.')

      expect(() => Bitacora.read(folder)).toThrow(expect.objectContaining({ name: 'UnknownTagError', tag: 'stroy' }))
    })
  })

  describe('#tagsInUse', () => {
    test('is the tags some post carries, in TAGS\' order', () => {
      expect(bitacora().tagsInUse.map(({ id }) => id)).toEqual(['story', 'privacy'])
    })
  })

  describe('#tagCounts', () => {
    test('is each tag in use with how many posts carry it', () => {
      expect(bitacora().tagCounts).toEqual([
        expect.objectContaining({ id: 'story', name: 'Story', count: 2 }),
        expect.objectContaining({ id: 'privacy', name: 'Privacy', count: 1 })
      ])
    })
  })

  describe('#postsTagged', () => {
    test('is the posts that carry the tag, newest first', () => {
      expect(bitacora().postsTagged('story').map(({ slug }) => slug)).toEqual(['newer', 'older'])
      expect(bitacora().postsTagged('privacy').map(({ slug }) => slug)).toEqual(['newer'])
      expect(bitacora().postsTagged('how-it-works')).toEqual([])
    })
  })

  describe('#pages', () => {
    test('is the index, one page per post and one per tag in use', () => {
      expect(bitacora().pages.map(({ path }) => path)).toEqual([
        'bitacora/',
        'bitacora/newer/',
        'bitacora/older/',
        'bitacora/tags/story/',
        'bitacora/tags/privacy/'
      ])
    })

    test('starts each post\'s page with the posts before and after it', () => {
      const [, newer, older] = bitacora().pages

      expect(newer.data).toMatchObject({ newer: null, older: expect.objectContaining({ slug: 'older' }) })
      expect(older.data).toMatchObject({ newer: expect.objectContaining({ slug: 'newer' }), older: null })
    })
  })
})
