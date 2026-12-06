import { readFileSync } from 'node:fs'
import { extensionIdFrom } from '../../../../tools/recorder/cli/recorder_browser.js'

describe('extensionIdFrom', () => {
  test('is the id Chromium gives the recorder extension for its manifest key', () => {
    const { key } = JSON.parse(readFileSync(new URL('../../../../tools/recorder/manifest.json', import.meta.url), 'utf8'))

    // Read from Chromium, which loaded the extension at this address.
    expect(extensionIdFrom(key)).toBe('kjgeheeingccdpnfgiicmkkndigbajcg')
  })
})
