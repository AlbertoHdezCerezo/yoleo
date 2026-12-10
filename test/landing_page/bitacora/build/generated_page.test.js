import { GeneratedPage } from '../../../../landing_page/bitacora/build/generated_page.js'
import { Post } from '../../../../landing_page/bitacora/build/post.js'

const post = new Post({ slug: 'why', title: 'Why "YoLeo" <exists>', date: '2026-12-01', lede: 'Because & so.', tags: ['story'], body: 'Body.' })

describe('GeneratedPage', () => {
  describe('.post', () => {
    test('is the post\'s page, loading the fonts and the stylesheet and started with the post', () => {
      const page = GeneratedPage.post(post, { newer: null, older: null })

      expect(page.htmlFile).toBe('bitacora/why/index.html')
      expect(page.scriptFile).toBe('bitacora/why/page.js')
      expect(page.script).toMatch(/^import ".*\/src\/app\/styles\/fonts\.js"\nimport ".*\/landing_page\/styles\.css"\nimport \{ startPostPage \} from ".*\/landing_page\/bitacora\/pages\/post_page\.js"/)
      expect(page.script).toContain(`startPostPage(${JSON.stringify({ post, newer: null, older: null })})`)
    })
  })

  describe('.tag', () => {
    test('is the tag\'s page, started with the tag and its posts', () => {
      const tag = { id: 'story', name: 'Story' }
      const page = GeneratedPage.tag(tag, { posts: [post], tags: [] })

      expect(page.path).toBe('bitacora/tags/story/')
      expect(page.script).toContain(`startTagPage(${JSON.stringify({ tag, posts: [post], tags: [] })})`)
    })
  })

  describe('#html', () => {
    test('is a document with the page\'s title and description escaped, the feed\'s link from the base, and its script', () => {
      const html = GeneratedPage.post(post, { newer: null, older: null }).html('/yoleo/')

      expect(html).toContain('<title>Why &#34;YoLeo&#34; &#60;exists&#62; · The Bitácora · YoLeo</title>')
      expect(html).toContain('<meta name="description" content="Because &#38; so." />')
      expect(html).toContain('href="/yoleo/feed.xml"')
      expect(html).toContain('<script type="module" src="./page.js"></script>')
    })
  })
})
