import { fileURLToPath } from 'node:url'

/** The browser modules that render the Bitácora's pages (landing_page/bitacora/pages/). */
const PAGES = fileURLToPath(new URL('../pages/', import.meta.url))

/** What every page of the site loads first: the bundled fonts and the site's stylesheet. */
const STYLES = [
  fileURLToPath(new URL('../../../src/app/styles/fonts.js', import.meta.url)),
  fileURLToPath(new URL('../../styles.css', import.meta.url))
]

const escapeHtml = (text) => text.replace(/[&<>"]/g, (character) => `&#${character.charCodeAt(0)};`)

/**
 * A page of the Bitácora the build makes from its Markdown: an `index.html`
 * and its entry script, which calls the page's start function (in
 * `landing_page/bitacora/pages/`) with the page's data. Neither file is on
 * disk: the `bitacora` Vite plugin serves them.
 *
 * @example
 * const page = GeneratedPage.post(post)
 * page.htmlFile   // 'bitacora/why-yoleo-exists/index.html'
 * page.scriptFile // 'bitacora/why-yoleo-exists/page.js'
 */
export class GeneratedPage {
  /**
   * @param {object} options
   * @param {string} options.path the page's folder from the site's root, `bitacora/why-yoleo-exists/`
   * @param {string} options.title the document's title
   * @param {string} options.description its meta description
   * @param {string} options.module the page module's file name in landing_page/bitacora/pages/
   * @param {string} options.start the function the module exports to start the page
   * @param {unknown} options.data what the function is called with, as JSON
   */
  constructor ({ path, title, description, module, start, data }) {
    Object.assign(this, { path, title, description, module, start, data })
  }

  /**
   * @param {import('./bitacora.js').Bitacora} bitacora
   * @returns {GeneratedPage} the Bitácora's index, at `bitacora/`: its posts and its releases
   */
  static index (bitacora) {
    return new GeneratedPage({
      path: 'bitacora/',
      title: 'The Bitácora · YoLeo',
      description: "YoLeo's log book: what changes in each release, and notes on how YoLeo is made.",
      module: 'index_page.js',
      start: 'startIndexPage',
      data: { posts: bitacora.posts, releases: bitacora.releases, tags: bitacora.tagCounts }
    })
  }

  /**
   * @param {import('./post.js').Post} post
   * @param {object} neighbours
   * @param {import('./post.js').Post | null} neighbours.newer the post after it, if any
   * @param {import('./post.js').Post | null} neighbours.older the post before it, if any
   * @returns {GeneratedPage} the post's page, at `bitacora/<slug>/`
   */
  static post (post, { newer, older }) {
    return new GeneratedPage({
      path: post.path,
      title: `${post.title} · The Bitácora · YoLeo`,
      description: post.lede,
      module: 'post_page.js',
      start: 'startPostPage',
      data: { post, newer, older }
    })
  }

  /**
   * @param {{ id: string, name: string }} tag
   * @param {object} options
   * @param {import('./post.js').Post[]} options.posts the posts that carry it
   * @param {import('./bitacora.js').TagCount[]} options.tags every tag in use, with its count
   * @returns {GeneratedPage} the tag's page, at `bitacora/tags/<id>/`
   */
  static tag (tag, { posts, tags }) {
    return new GeneratedPage({
      path: `bitacora/tags/${tag.id}/`,
      title: `${tag.name} · The Bitácora · YoLeo`,
      description: `Bitácora posts tagged ${tag.name}.`,
      module: 'tag_page.js',
      start: 'startTagPage',
      data: { tag, posts, tags }
    })
  }

  /** @returns {string} the page's HTML file from the site's root */
  get htmlFile () {
    return `${this.path}index.html`
  }

  /** @returns {string} its entry script from the site's root */
  get scriptFile () {
    return `${this.path}page.js`
  }

  /**
   * @param {string} base the site's address on its host (Vite's `base`), for the feed's link
   * @returns {string} the page's HTML document
   */
  html (base) {
    return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(this.title)}</title>
    <meta name="description" content="${escapeHtml(this.description)}" />
    <link rel="alternate" type="application/rss+xml" title="The Bitácora" href="${base}feed.xml" />
  </head>
  <body class="tw:m-0 tw:bg-page">
    <noscript>YoLeo is an independent project, not made by, endorsed by or affiliated with reMarkable AS. This site needs JavaScript to show its pages.</noscript>
    <script type="module" src="./page.js"></script>
  </body>
</html>
`
  }

  /** @returns {string} the entry script: the fonts and the stylesheet, then the page module's start function, called with the page's data */
  get script () {
    const styles = STYLES.map((file) => `import ${JSON.stringify(file)}\n`).join('')
    return `${styles}import { ${this.start} } from ${JSON.stringify(`${PAGES}${this.module}`)}\n\n${this.start}(${JSON.stringify(this.data)})\n`
  }
}
