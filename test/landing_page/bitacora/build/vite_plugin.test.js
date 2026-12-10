import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { jest } from '@jest/globals'
import { bitacora } from '../../../../landing_page/bitacora/build/vite_plugin.js'

describe('bitacora', () => {
  let root

  beforeEach(() => {
    root = `${mkdtempSync(join(tmpdir(), 'site-'))}/`
    mkdirSync(join(root, 'bitacora', 'posts'), { recursive: true })
    mkdirSync(join(root, 'bitacora', 'releases'))
    writeFileSync(join(root, 'bitacora', 'posts', 'why.md'), '---\ntitle: Why\ndate: 2026-12-01\nlede: Because.\ntags:\n  - story\n---\nBody.')
  })

  afterEach(() => rmSync(root, { recursive: true }))

  const plugin = () => bitacora({ root, siteUrl: 'https://example.com/' })

  test('fails when a post carries a tag that is not in TAGS', () => {
    writeFileSync(join(root, 'bitacora', 'posts', 'typo.md'), '---\ntitle: Typo\ndate: 2026-12-02\nlede: Oops.\ntags:\n  - stroy\n---\nBody.')

    expect(plugin).toThrow(expect.objectContaining({ name: 'UnknownTagError' }))
  })

  test('adds the generated pages to the build\'s input', () => {
    expect(plugin().config().build.rolldownOptions.input).toEqual([
      `${root}bitacora/index.html`,
      `${root}bitacora/why/index.html`,
      `${root}bitacora/tags/story/index.html`
    ])
  })

  test('resolves and loads a page\'s HTML and its entry script, absolute or relative to the page', () => {
    const instance = plugin()
    instance.configResolved({ base: '/' })
    const html = instance.resolveId(`${root}bitacora/why/index.html`)
    const script = instance.resolveId('./page.js', `${root}bitacora/why/index.html?html-proxy&index=0.js`)

    expect(script).toBe(`${root}bitacora/why/page.js`)
    expect(instance.load(html)).toContain('<title>Why · The Bitácora · YoLeo</title>')
    expect(instance.load(script)).toContain('startPostPage(')
    expect(instance.resolveId('/bitacora/tags/story/page.js')).toBe(`${root}bitacora/tags/story/page.js`)
  })

  test('leaves every other module to Vite', () => {
    expect(plugin().resolveId('./landing.js', `${root}index.html`)).toBeNull()
    expect(plugin().load(`${root}landing.js`)).toBeNull()
  })

  test('resolves and loads the landing page\'s newest posts and releases', () => {
    const instance = plugin()
    const id = instance.resolveId('virtual:bitacora/latest')

    expect(instance.load(id)).toContain('export const posts = [{"slug":"why"')
    expect(instance.load(id)).toContain('export const releases = []')
  })

  test('writes feed.xml with the posts', () => {
    const emitFile = jest.fn()
    plugin().generateBundle.call({ emitFile })

    expect(emitFile).toHaveBeenCalledWith(expect.objectContaining({ type: 'asset', fileName: 'feed.xml', source: expect.stringContaining('<title>Why</title>') }))
  })
})
