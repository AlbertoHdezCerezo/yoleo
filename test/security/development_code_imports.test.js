import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

// The recorder (tools/) and the test support (test/) never reach the
// extension: nothing under src/ imports them, and the manifest names only
// files under src/.

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const SRC = join(ROOT, 'src')
const DEVELOPMENT_ONLY = ['tools', 'test']

const filesUnder = (directory) => readdirSync(directory, { withFileTypes: true }).flatMap((entry) => (
  entry.isDirectory() ? filesUnder(join(directory, entry.name)) : [join(directory, entry.name)]
))

// Every module specifier a file imports or re-exports, static or dynamic.
const importsOf = (text) => [...text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g)].map(([, specifier]) => specifier)

const SOURCES = filesUnder(SRC).filter((file) => /\.(js|mjs|css|html)$/.test(file))

describe('src/', () => {
  test.each(SOURCES.map((file) => [relative(ROOT, file), file]))('%s imports nothing from tools/ or test/', (_, file) => {
    const reached = importsOf(readFileSync(file, 'utf8'))
      .filter((specifier) => specifier.startsWith('.'))
      .map((specifier) => relative(ROOT, join(file, '..', specifier)).split('/')[0])

    DEVELOPMENT_ONLY.forEach((directory) => expect(reached).not.toContain(directory))
  })

  test('the manifest names no file outside src/', () => {
    const manifest = readFileSync(join(SRC, 'manifest.json'), 'utf8')

    expect(manifest).not.toMatch(/\.\.\//)
  })
})
