import { CancelDownloads } from '../../../../src/app/events/downloads/cancel_downloads.js'

const brokenRules = event => event.errors.map(({ field, rule }) => ({ field, rule }))

describe('CancelDownloads', () => {
  describe('constructor', () => {
    test('is valid with the ids of the downloads', () => {
      const event = new CancelDownloads({ ids: ['download-fixture-1', 'download-fixture-2'] }, { sender: 'popup' })

      expect(event.validate()).toBe(true)
      expect(event.ids).toEqual(['download-fixture-1', 'download-fixture-2'])
    })

    test('breaks listsAtLeastOneId with no id', () => {
      const event = new CancelDownloads({ ids: [] }, { sender: 'popup' })

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field: 'ids', rule: 'listsAtLeastOneId' }])
    })

    test('breaks listsAtLeastOneId without ids, which start as none', () => {
      const event = new CancelDownloads({}, { sender: 'popup' })

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field: 'ids', rule: 'listsAtLeastOneId' }])
    })

    test('breaks type for ids that are not a list', () => {
      const event = new CancelDownloads({ ids: 'download-fixture-1' }, { sender: 'popup' })

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field: 'ids', rule: 'type' }])
    })
  })
})
