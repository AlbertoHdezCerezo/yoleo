import { DownloadsRemoved } from '../../../../src/app/events/downloads/downloads_removed.js'

const brokenRules = event => event.errors.map(({ field, rule }) => ({ field, rule }))

describe('DownloadsRemoved', () => {
  describe('constructor', () => {
    test('is valid with the ids of the downloads removed', () => {
      const event = new DownloadsRemoved({ ids: ['download-fixture-1', 'download-fixture-2'] }, { sender: 'background' })

      expect(event.validate()).toBe(true)
      expect(event.ids).toEqual(['download-fixture-1', 'download-fixture-2'])
    })

    test('breaks listsAtLeastOneId with no id', () => {
      const event = new DownloadsRemoved({ ids: [] }, { sender: 'background' })

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field: 'ids', rule: 'listsAtLeastOneId' }])
    })

    test('breaks listsAtLeastOneId without ids, which start as none', () => {
      const event = new DownloadsRemoved({}, { sender: 'background' })

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field: 'ids', rule: 'listsAtLeastOneId' }])
    })

    test('breaks type for ids that are not a list', () => {
      const event = new DownloadsRemoved({ ids: 'download-fixture-1' }, { sender: 'background' })

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field: 'ids', rule: 'type' }])
    })
  })
})
