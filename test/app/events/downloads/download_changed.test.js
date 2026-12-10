import { DownloadChanged } from '../../../../src/app/events/downloads/download_changed.js'

const brokenRules = event => event.errors.map(({ field, rule }) => ({ field, rule }))
const context = { sender: 'background' }

describe('DownloadChanged', () => {
  describe('#validate', () => {
    test('is true with a download and its attempt', () => {
      const event = new DownloadChanged({ download: { id: 'd1', state: 'queued' }, attempt: { id: 'a1', state: 'queued' } }, context)

      expect(event.validate()).toBe(true)
    })

    test('breaks required without them', () => {
      const event = new DownloadChanged({}, context)

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field: 'download', rule: 'required' }, { field: 'attempt', rule: 'required' }])
    })
  })
})
