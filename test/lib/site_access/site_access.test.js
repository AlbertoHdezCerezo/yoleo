import { SiteAccess } from '../../../src/lib/site_access/index.js'
import { FakePermissions } from '../../support/browser/fake_permissions.js'

const LINK = 'https://site.example/private/report-fixture.pdf'
const ORIGIN = 'https://site.example/*'

describe('SiteAccess', () => {
  describe('constructor', () => {
    afterEach(() => {
      delete process.env.EXTENSION_PUBLIC_BROWSER
      delete globalThis.browser
    })

    test("asks the browser's permissions API unless given one", async () => {
      process.env.EXTENSION_PUBLIC_BROWSER = 'firefox'
      globalThis.browser = { permissions: new FakePermissions({ granted: [ORIGIN] }) }

      await expect(new SiteAccess().has(LINK)).resolves.toBe(true)
    })
  })

  describe('#originOf', () => {
    const siteAccess = new SiteAccess({ permissions: new FakePermissions() })

    test.each([
      ['an https: link', 'https://site.example/report.pdf', 'https://site.example/*'],
      ['an http: link', 'http://site.example/report.pdf', 'http://site.example/*'],
      ['a link with a port, which the pattern leaves out', 'https://site.example:8443/report.pdf', 'https://site.example/*'],
      ['a link with a path, a query and a fragment', 'https://files.site.example/a/b/report.pdf?v=2#page=3', 'https://files.site.example/*']
    ])('is the pattern of the site for %s', (_, link, origin) => {
      expect(siteAccess.originOf(link)).toBe(origin)
    })
  })

  describe('#has', () => {
    test("is true when the link's site is granted", async () => {
      const siteAccess = new SiteAccess({ permissions: new FakePermissions({ granted: [ORIGIN] }) })

      await expect(siteAccess.has(LINK)).resolves.toBe(true)
    })

    test("is false when only another site, or the site's other scheme, is granted", async () => {
      const permissions = new FakePermissions({ granted: ['https://other.example/*', 'http://site.example/*'] })
      const siteAccess = new SiteAccess({ permissions })

      await expect(siteAccess.has(LINK)).resolves.toBe(false)
    })
  })

  describe('#request', () => {
    test("asks for the link's site only", async () => {
      const permissions = new FakePermissions()

      await new SiteAccess({ permissions }).request(LINK)

      expect(permissions.requests).toEqual([{ origins: [ORIGIN] }])
    })

    test('is true when the reader grants it, and the site is then granted', async () => {
      const siteAccess = new SiteAccess({ permissions: new FakePermissions({ accepts: true }) })

      await expect(siteAccess.request(LINK)).resolves.toBe(true)
      await expect(siteAccess.has(LINK)).resolves.toBe(true)
    })

    test('is false when the reader refuses, and the site stays without access', async () => {
      const siteAccess = new SiteAccess({ permissions: new FakePermissions({ accepts: false }) })

      await expect(siteAccess.request(LINK)).resolves.toBe(false)
      await expect(siteAccess.has(LINK)).resolves.toBe(false)
    })
  })
})
