import { ResumeDownloads } from '../../../../src/app/events/downloads/resume_downloads.js'

const brokenRules = event => event.errors.map(({ field, rule }) => ({ field, rule }))

describe('ResumeDownloads', () => {
  describe('constructor', () => {
    test('is valid with the ids of the downloads', () => {
      const event = new ResumeDownloads({ ids: ['download-fixture-1', 'download-fixture-2'] }, { sender: 'popup' })

      expect(event.validate()).toBe(true)
      expect(event.ids).toEqual(['download-fixture-1', 'download-fixture-2'])
    })

    test('breaks listsAtLeastOneId with no id', () => {
      const event = new ResumeDownloads({ ids: [] }, { sender: 'popup' })

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field: 'ids', rule: 'listsAtLeastOneId' }])
    })

    test('breaks listsAtLeastOneId without ids, which start as none', () => {
      const event = new ResumeDownloads({}, { sender: 'popup' })

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field: 'ids', rule: 'listsAtLeastOneId' }])
    })

    test('breaks type for ids that are not a list', () => {
      const event = new ResumeDownloads({ ids: 'download-fixture-1' }, { sender: 'popup' })

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field: 'ids', rule: 'type' }])
    })
  })
})
