import { DownloadChanged } from '../../../../src/app/events/downloads/download_changed.js'

const brokenRules = event => event.errors.map(({ field, rule }) => ({ field, rule }))

const DOWNLOAD = { id: 'download-fixture', state: 'reading' }
const ATTEMPT = { id: 'attempt-fixture', downloadId: 'download-fixture', number: 1, state: 'reading' }

describe('DownloadChanged', () => {
  describe('constructor', () => {
    test('is valid with the download and its latest attempt, as toObject()s', () => {
      const event = new DownloadChanged({ download: DOWNLOAD, attempt: ATTEMPT }, { sender: 'background' })

      expect(event.validate()).toBe(true)
      expect(event.download).toEqual(DOWNLOAD)
      expect(event.attempt).toEqual(ATTEMPT)
    })

    test.each(['download', 'attempt'])('breaks required without its %s', field => {
      const fields = { download: DOWNLOAD, attempt: ATTEMPT }
      delete fields[field]
      const event = new DownloadChanged(fields, { sender: 'background' })

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field, rule: 'required' }])
    })
  })
})
