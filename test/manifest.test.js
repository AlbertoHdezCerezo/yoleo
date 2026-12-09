import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { PAGES } from '../src/lib/messaging/sender.js'

const ROOT = new URL('../', import.meta.url)

// The manifest's site access (SE-9): every website optional, asked one site
// at a time, and only the reMarkable hosts granted at install.

const manifest = JSON.parse(readFileSync(new URL('src/manifest.json', ROOT), 'utf8'))

const EVERY_SITE = ['https://*/*', 'http://*/*']
const REMARKABLE_HOST = /^https:\/\/(app|auth|web\.eu\.tectonic)\.remarkable\.com\/|^https:\/\/storage\.googleapis\.com\/rm-client-file-imports-/

// What the browser grants at install, for every browser and for each one.
const INSTALL_KEYS = ['permissions', 'host_permissions', 'chromium:permissions', 'chromium:host_permissions', 'firefox:permissions']
const isSiteAccess = (permission) => permission === '<all_urls>' || permission.includes('://')

/**
 * For each browser's build: the background script and YoLeo's pages, as the
 * built manifest names them.
 */
const BUILDS = [
  {
    script: 'build',
    output: 'dist/chromium/',
    backgroundScriptsOf: ({ background }) => [background.service_worker],
    pagesOf: (built) => ({ popup: built.action.default_popup, sidePanel: built.side_panel.default_path, manager: built.options_ui.page })
  },
  {
    script: 'build:firefox',
    output: 'dist/firefox/',
    backgroundScriptsOf: ({ background }) => background.scripts,
    pagesOf: (built) => ({ popup: built.browser_action.default_popup, sidePanel: built.sidebar_action.default_panel, manager: built.options_ui.page })
  }
]

const builtManifests = {}

/**
 * Builds once per browser, for every spec on that build.
 *
 * @param {{ script: string, output: string }} build
 * @returns {object} its built manifest
 */
const builtManifest = ({ script, output }) => {
  builtManifests[script] ??= (() => {
    execFileSync('npm', ['run', script, '--silent', '--', '--silent'], { cwd: ROOT, stdio: 'ignore' })
    return JSON.parse(readFileSync(new URL('manifest.json', new URL(output, ROOT)), 'utf8'))
  })()
  return builtManifests[script]
}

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

  test.each(BUILDS)('npm run $script declares the background, with its script bundled', (build) => {
    const built = new URL(build.output, ROOT)

    const scripts = build.backgroundScriptsOf(builtManifest(build))
    expect(scripts).toHaveLength(1)
    const file = new URL(scripts[0], built)
    expect(existsSync(file)).toBe(true)
    // Bundled: the source's imports are inlined, so nothing is left to load
    expect(readFileSync(file, 'utf8')).not.toMatch(/^import\s/m)
  }, BUILD_TIMEOUT)

  test.each(BUILDS)('npm run $script declares the popup, the side panel and the Manager at the paths the router knows them by', (build) => {
    const pages = build.pagesOf(builtManifest(build))

    expect(pages).toEqual(PAGES)
    Object.values(pages).forEach(page => expect(existsSync(new URL(page, new URL(build.output, ROOT)))).toBe(true))
  }, BUILD_TIMEOUT)

  test('npm run build asks Chrome for the side panel', () => {
    expect(builtManifest(BUILDS[0]).permissions).toContain('sidePanel')
  }, BUILD_TIMEOUT)

  test.each(BUILDS)('npm run $script opens the Manager in a tab, and registers no content script (SE-9)', (build) => {
    const built = builtManifest(build)

    expect(built.options_ui.open_in_tab).toBe(true)
    expect(built.content_scripts).toBeUndefined()
  }, BUILD_TIMEOUT)
})
