import { UnsupportedBrowserError } from './errors.js'

/**
 * The browser's extension APIs (`runtime`, `permissions`, `storage`, …) for
 * the browser this build is for. Extension.js builds once per browser and
 * writes its name where `process.env.EXTENSION_PUBLIC_BROWSER` is read. Every
 * browser YoLeo supports is a case here, as it has its keys in the manifest
 * (`chromium:`, `firefox:`): supporting another one means adding its case.
 * See docs/design/browser.md.
 *
 * @example
 * new SiteAccess({ permissions: extensionApi().permissions })
 *
 * @param {string} [browser] the build's target unless given
 * @returns {object} the namespace of the extension APIs: `chrome` or `browser`
 * @throws {UnsupportedBrowserError} for a browser with no case, or a run that is no build (Jest, Storybook)
 */
export function extensionApi (browser = process.env.EXTENSION_PUBLIC_BROWSER) {
  switch (browser) {
    // Manifest V3: `chrome` answers with promises.
    case 'chrome':
    case 'chromium':
    case 'edge':
    case 'chromium-based':
      return globalThis.chrome
    // Manifest V2: only `browser` answers with promises; `chrome` takes callbacks.
    case 'firefox':
    case 'gecko-based':
      return globalThis.browser
    default:
      throw new UnsupportedBrowserError(`No extension API for the browser "${browser}"`)
  }
}
