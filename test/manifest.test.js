import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'

const ROOT = new URL('../', import.meta.url)

// The manifest's site access (SE-9): every website optional, asked one site
// at a time, and only the reMarkable hosts granted at install.

const manifest = JSON.parse(readFileSync(new URL('src/manifest.json', ROOT), 'utf8'))

const EVERY_SITE = ['https://*/*', 'http://*/*']
const REMARKABLE_HOST = /^https:\/\/(app|auth|web\.eu\.tectonic)\.remarkable\.com\/|^https:\/\/storage\.googleapis\.com\/rm-client-file-imports-/

// What the browser grants at install, for every browser and for each one.
const INSTALL_KEYS = ['permissions', 'host_permissions', 'chromium:permissions', 'chromium:host_permissions', 'firefox:permissions']
const isSiteAccess = (permission) => permission === '<all_urls>' || permission.includes('://')

/** The background script, as the built manifest names it, for each browser's build. */
const BUILDS = [
  { script: 'build', output: 'dist/chromium/', backgroundScriptsOf: ({ background }) => [background.service_worker] },
  { script: 'build:firefox', output: 'dist/firefox/', backgroundScriptsOf: ({ background }) => background.scripts }
]

/** A build takes seconds. */
const BUILD_TIMEOUT = 120_000

describe('src/manifest.json', () => {
  test.each([
    ['Chromium', 'chromium:optional_host_permissions'],
    ['Firefox', 'firefox:optional_permissions']
  ])('declares every website as optional site access for %s', (_, key) => {
    expect(manifest[key]).toEqual(EVERY_SITE)
  })

  test.each([
    ['Chromium', 'chromium:permissions'],
    ['Firefox', 'firefox:permissions']
  ])('asks %s to read a page only when the reader clicks YoLeo there (activeTab, scripting)', (_, key) => {
    expect(manifest[key]).toEqual(expect.arrayContaining(['activeTab', 'scripting']))
  })

  test('grants no website at install, only the reMarkable hosts', () => {
    const granted = INSTALL_KEYS.flatMap((key) => manifest[key] ?? []).filter(isSiteAccess)

    expect(granted.length).toBeGreaterThan(0)
    granted.forEach((origin) => expect(origin).toMatch(REMARKABLE_HOST))
  })

  test.each(BUILDS)('npm run $script declares the background, with its script bundled', ({ script, output, backgroundScriptsOf }) => {
    execFileSync('npm', ['run', script, '--silent', '--', '--silent'], { cwd: ROOT, stdio: 'ignore' })
    const built = new URL(output, ROOT)
    const builtManifest = JSON.parse(readFileSync(new URL('manifest.json', built), 'utf8'))

    const scripts = backgroundScriptsOf(builtManifest)
    expect(scripts).toHaveLength(1)
    const file = new URL(scripts[0], built)
    expect(existsSync(file)).toBe(true)
    // Bundled: the source's imports are inlined, so nothing is left to load
    expect(readFileSync(file, 'utf8')).not.toMatch(/^import\s/m)
  }, BUILD_TIMEOUT)
})
