import { Sender } from '../../../src/lib/messaging/sender.js'
import { FakeBrowser } from '../../support/browser/fake_runtime.js'

const browser = new FakeBrowser()
const background = browser.background()
const senderOf = context => new Sender(context.sender, background)

describe('Sender', () => {
  describe('#page', () => {
    test.each([
      ['popup/index.html', 'popup'],
      ['side_panel/index.html', 'sidePanel'],
      ['manager/index.html', 'manager']
    ])('is the name of the YoLeo page at %s', (path, name) => {
      expect(senderOf(browser.page(path)).page).toBe(name)
    })

    test('is the page\'s name whatever its query or fragment', () => {
      const sender = new Sender({ ...browser.page('manager/index.html').sender, url: background.getURL('manager/index.html?tab=downloads#d1') }, background)

      expect(sender.page).toBe('manager')
    })

    test.each([
      ['the background', browser.background()],
      ['another document of the extension', browser.page('offscreen/index.html')],
      ['a content script', browser.contentScript('https://site.example/popup/index.html')],
      ['another extension\'s page of the same path', browser.otherExtensionPage('popup/index.html')]
    ])('is null for %s', (_, context) => {
      expect(senderOf(context).page).toBeNull()
    })

    test('is null when the browser gives no address', () => {
      expect(new Sender({ id: background.id }, background).page).toBeNull()
    })
  })

  describe('#isYoLeo', () => {
    test.each([
      ['a YoLeo page', browser.page('popup/index.html')],
      ['the background', browser.background()]
    ])('is true for %s', (_, context) => {
      expect(senderOf(context).isYoLeo).toBe(true)
    })

    test.each([
      ['a content script', browser.contentScript('https://site.example/')],
      ['a web page', { sender: { url: 'https://site.example/' } }],
      ['another extension', browser.otherExtensionPage('popup/index.html')]
    ])('is false for %s', (_, context) => {
      expect(senderOf(context).isYoLeo).toBe(false)
    })
  })
})
