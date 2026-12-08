import { PreviewDownload } from '../../../../src/app/events/downloads/preview_download.js'

const brokenRules = event => event.errors.map(({ field, rule }) => ({ field, rule }))
const previewOf = link => new PreviewDownload({ link }, { sender: 'popup' })

describe('PreviewDownload', () => {
  describe('#validate', () => {
    test.each([
      'https://arxiv.org/pdf/1706.03762.pdf',
      'http://example.com/papers/attention.pdf'
    ])('is true for a web address: %s', (link) => {
      expect(previewOf(link).validate()).toBe(true)
    })

    test.each([
      'not a link',
      '/papers/attention.pdf',
      'ftp://example.com/attention.pdf',
      'javascript:alert(1)'
    ])('breaks linkIsAWebAddress for a link that is not a web address: %s', (link) => {
      const event = previewOf(link)

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field: 'link', rule: 'linkIsAWebAddress' }])
    })

    test('breaks required without a link', () => {
      const event = new PreviewDownload({}, { sender: 'popup' })

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field: 'link', rule: 'required' }])
    })
  })
})
