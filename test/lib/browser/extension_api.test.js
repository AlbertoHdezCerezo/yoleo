import { extensionApi, UnsupportedBrowserError } from '../../../src/lib/browser/index.js'

// Each browser's global, as it is in the extension: specs see which one comes back.
const CHROME = { name: 'chrome-fixture' }
const BROWSER = { name: 'browser-fixture' }

describe('extensionApi', () => {
  beforeEach(() => {
    globalThis.chrome = CHROME
    globalThis.browser = BROWSER
  })

  afterEach(() => {
    delete globalThis.chrome
    delete globalThis.browser
  })

  test.each(['chrome', 'chromium', 'edge', 'chromium-based'])('is `chrome` for a %s build', (browser) => {
    expect(extensionApi(browser)).toBe(CHROME)
  })

  test.each(['firefox', 'gecko-based'])('is `browser` for a %s build', (browser) => {
    expect(extensionApi(browser)).toBe(BROWSER)
  })

  test('fails for a browser it has no case for', () => {
    expect(() => extensionApi('safari')).toThrow(UnsupportedBrowserError)
  })

  test('fails when run outside a build, which names no browser', () => {
    expect(() => extensionApi()).toThrow(UnsupportedBrowserError)
  })
})
