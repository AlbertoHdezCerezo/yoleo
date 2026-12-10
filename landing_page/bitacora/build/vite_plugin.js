import { dirname, join } from 'node:path'
import { Bitacora } from './bitacora.js'
import { Feed } from './feed.js'

/** Where the feed is written, from the site's root. */
const FEED_FILE = 'feed.xml'

/** The module the landing page imports its Bitácora section's posts and releases from. */
const LATEST_MODULE = 'virtual:bitacora/latest'
/** How many of each the landing page shows: the newest. */
const LATEST_POSTS = 3
const LATEST_RELEASES = 2

/**
 * The Vite plugin that builds the Bitácora from its Markdown: it reads
 * `landing_page/bitacora/posts/` and `releases/`, adds the index, one page
 * per post and one per tag in use to the build's pages, serves their HTML and
 * entry scripts (which are never on disk) and writes `feed.xml`. The landing
 * page imports the newest posts and releases from `virtual:bitacora/latest`
 * (`export const posts`, `export const releases`). A file that
 * breaks the rules (a missing header field, a tag not in TAGS) fails the
 * build; under the dev server it is logged, and the pages keep what they had
 * until the file is fixed.
 * See "The Bitácora" in docs/design/landing_page.md.
 *
 * @example
 * // landing_page/vite.config.js
 * plugins: [bitacora({ root, siteUrl: SITE_URL })]
 *
 * @param {object} options
 * @param {string} options.root the site's folder, landing_page/, ending in `/`
 * @param {string} options.siteUrl the site's absolute address, ending in `/`, for the feed's links
 * @returns {import('vite').Plugin}
 */
export const bitacora = ({ root, siteUrl }) => {
  const folder = join(root, 'bitacora')
  let current = Bitacora.read(folder)
  let base = '/'

  /** The generated page whose HTML file or entry script this is (an absolute path or an address from the root), if any. */
  const pageOf = (id) => {
    const path = id.startsWith(root) ? id.slice(root.length) : id.replace(/^\//, '')
    return current.pages.find(({ htmlFile, scriptFile }) => path === htmlFile || path === scriptFile)
  }

  return {
    name: 'yoleo-bitacora',

    config: () => ({ build: { rolldownOptions: { input: current.pages.map(({ htmlFile }) => `${root}${htmlFile}`) } } }),

    configResolved: (config) => { base = config.base },

    resolveId: (id, importer) => {
      if (id === LATEST_MODULE) return `\0${LATEST_MODULE}`
      const absolute = id.startsWith('.') && importer ? join(dirname(importer), id) : id
      const page = pageOf(absolute)
      if (!page) return null
      return `${root}${absolute.endsWith('.html') ? page.htmlFile : page.scriptFile}`
    },

    load: (id) => {
      if (id === `\0${LATEST_MODULE}`) {
        return `export const posts = ${JSON.stringify(current.posts.slice(0, LATEST_POSTS))}\n` +
          `export const releases = ${JSON.stringify(current.releases.slice(0, LATEST_RELEASES))}\n`
      }
      const page = pageOf(id)
      if (!page) return null
      return id.endsWith('.html') ? page.html(base) : page.script
    },

    generateBundle () {
      this.emitFile({ type: 'asset', fileName: FEED_FILE, source: new Feed({ bitacora: current, siteUrl }).xml })
    },

    configureServer: (server) => {
      // Rereads the Markdown when a file changes, and reloads the open pages with what it now says.
      server.watcher.add(folder)
      server.watcher.on('all', (_event, file) => {
        if (!file.startsWith(folder) || !file.endsWith('.md')) return
        try {
          current = Bitacora.read(folder)
          server.moduleGraph.invalidateAll()
          server.ws.send({ type: 'full-reload' })
        } catch (error) {
          // The pages keep the last Markdown that read well until the file is fixed.
          server.config.logger.error(error.message)
        }
      })

      // Serves the generated pages and the feed; Vite serves only the pages on disk.
      server.middlewares.use(async (request, response, next) => {
        const url = new URL(request.url, 'http://localhost').pathname.slice(base.length)
        if (url === FEED_FILE) {
          response.setHeader('Content-Type', 'application/rss+xml; charset=utf-8')
          return response.end(new Feed({ bitacora: current, siteUrl }).xml)
        }
        const page = current.pages.find(({ path, htmlFile }) => url === path || url === htmlFile)
        if (!page) return next()
        try {
          response.setHeader('Content-Type', 'text/html; charset=utf-8')
          response.end(await server.transformIndexHtml(request.url, page.html(base)))
        } catch (error) {
          next(error)
        }
      })
    }
  }
}
