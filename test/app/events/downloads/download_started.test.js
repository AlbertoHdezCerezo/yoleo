import { DownloadStarted } from '../../../../src/app/events/downloads/download_started.js'

const brokenRules = event => event.errors.map(({ field, rule }) => ({ field, rule }))
const context = { replyTo: 'e1', sender: 'background' }

describe('DownloadStarted', () => {
  describe('#validate', () => {
    test('is true with the download and its attempt', () => {
      const event = new DownloadStarted({ download: { id: 'download-1' }, attempt: { id: 'attempt-1' } }, context)

      expect(event.validate()).toBe(true)
    })

    test('breaks required without them', () => {
      const event = new DownloadStarted({}, context)

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field: 'download', rule: 'required' }, { field: 'attempt', rule: 'required' }])
    })
  })
})
