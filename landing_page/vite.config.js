// The website's build: a multi-page Vite site, one page per index.html
// under landing_page/ (landing_page/bitacora/index.html is /bitacora/). Run
// it from the repository's root (npm run dev:landing-page, npm run
// build:landing-page), so Tailwind and PostCSS find their configuration
// there. See docs/design/landing_page.md.

import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const root = fileURLToPath(new URL('.', import.meta.url))

/** Every page of the site: adding one is adding its index.html. */
const pages = readdirSync(root, { recursive: true })
  .filter((path) => path.endsWith('.html'))
  .map((path) => `${root}${path}`)

export default defineConfig({
  root,
  build: {
    outDir: fileURLToPath(new URL('../dist/landing_page', import.meta.url)),
    emptyOutDir: true,
    rolldownOptions: { input: pages }
  }
})
