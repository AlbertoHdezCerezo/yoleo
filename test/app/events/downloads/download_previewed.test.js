import { DownloadPreviewed } from '../../../../src/app/events/downloads/download_previewed.js'

const brokenRules = event => event.errors.map(({ field, rule }) => ({ field, rule }))
const context = { replyTo: 'e1', sender: 'background' }

describe('DownloadPreviewed', () => {
  describe('#validate', () => {
    test('is true with a preview', () => {
      const event = new DownloadPreviewed({ preview: { url: 'https://example.com/a.pdf', checks: [] } }, context)

      expect(event.validate()).toBe(true)
    })

    test('breaks required without a preview', () => {
      const event = new DownloadPreviewed({}, context)

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field: 'preview', rule: 'required' }])
    })
  })
})
