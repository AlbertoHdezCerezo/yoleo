import { readFileSync } from 'node:fs'

// The manifest's site access (SE-9): every website optional, asked one site
// at a time, and only the reMarkable hosts granted at install.

const manifest = JSON.parse(readFileSync(new URL('../src/manifest.json', import.meta.url), 'utf8'))

const EVERY_SITE = ['https://*/*', 'http://*/*']
const REMARKABLE_HOST = /^https:\/\/(app|auth|web\.eu\.tectonic)\.remarkable\.com\/|^https:\/\/storage\.googleapis\.com\/rm-client-file-imports-/

// What the browser grants at install, for every browser and for each one.
const INSTALL_KEYS = ['permissions', 'host_permissions', 'chromium:permissions', 'chromium:host_permissions', 'firefox:permissions']
const isSiteAccess = (permission) => permission === '<all_urls>' || permission.includes('://')

describe('src/manifest.json', () => {
  test.each([
    ['Chromium', 'chromium:optional_host_permissions'],
    ['Firefox', 'firefox:optional_permissions']
  ])('declares every website as optional site access for %s', (_, key) => {
    expect(manifest[key]).toEqual(EVERY_SITE)
  })

  test('grants no website at install, only the reMarkable hosts', () => {
    const granted = INSTALL_KEYS.flatMap((key) => manifest[key] ?? []).filter(isSiteAccess)

    expect(granted.length).toBeGreaterThan(0)
    granted.forEach((origin) => expect(origin).toMatch(REMARKABLE_HOST))
  })
})
