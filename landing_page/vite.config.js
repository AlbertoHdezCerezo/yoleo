// The website's build: a multi-page Vite site, one page per index.html
// under landing_page/ (landing_page/bitacora/index.html is /bitacora/). Run
// it from the repository's root (npm run dev:landing-page, npm run
// build:landing-page), so Tailwind and PostCSS find their configuration
// there. See docs/design/landing_page.md.

import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { bitacora } from './bitacora/build/vite_plugin.js'

const root = fileURLToPath(new URL('.', import.meta.url))

/** The site's address on the web, for the feed's links: GitHub Pages' until a domain is chosen (#387). */
const SITE_URL = 'https://albertohdezcerezo.github.io/yoleo/'

/** Every page of the site on disk: adding one is adding its index.html. The Bitácora's pages come from its plugin. */
const pages = readdirSync(root, { recursive: true })
  .filter((path) => path.endsWith('.html'))
  .map((path) => `${root}${path}`)

export default defineConfig({
  root,
  plugins: [bitacora({ root, siteUrl: SITE_URL })],
  build: {
    outDir: fileURLToPath(new URL('../dist/landing_page', import.meta.url)),
    emptyOutDir: true,
    rolldownOptions: { input: pages }
  }
})
