import { StartDownload } from '../../../../src/app/events/downloads/start_download.js'

const brokenRules = event => event.errors.map(({ field, rule }) => ({ field, rule }))
const startOf = fields => new StartDownload(fields, { sender: 'popup' })

describe('StartDownload', () => {
  describe('constructor', () => {
    test('leaves both folder flags off unless given', () => {
      const event = startOf({ link: 'https://arxiv.org/pdf/1706.03762.pdf' })

      expect(event.folderForSite).toBe(false)
      expect(event.folderAsDefault).toBe(false)
    })
  })

  describe('#validate', () => {
    test.each([
      'https://arxiv.org/pdf/1706.03762.pdf',
      'http://example.com/papers/attention.pdf'
    ])('is true for a web address: %s', (link) => {
      expect(startOf({ link, name: 'Attention', folderPath: '/Papers', folderForSite: true }).validate()).toBe(true)
    })

    test.each([
      'not a link',
      '/papers/attention.pdf',
      'ftp://example.com/attention.pdf'
    ])('breaks linkIsAWebAddress for a link that is not a web address: %s', (link) => {
      const event = startOf({ link })

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field: 'link', rule: 'linkIsAWebAddress' }])
    })

    test('breaks required without a link', () => {
      const event = startOf({})

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field: 'link', rule: 'required' }])
    })
  })
})
