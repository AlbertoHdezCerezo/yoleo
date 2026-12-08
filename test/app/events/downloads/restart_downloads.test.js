import { RestartDownloads } from '../../../../src/app/events/downloads/restart_downloads.js'

const brokenRules = event => event.errors.map(({ field, rule }) => ({ field, rule }))

describe('RestartDownloads', () => {
  describe('constructor', () => {
    test('is valid with the ids of the downloads', () => {
      const event = new RestartDownloads({ ids: ['download-fixture-1', 'download-fixture-2'] }, { sender: 'manager' })

      expect(event.validate()).toBe(true)
      expect(event.ids).toEqual(['download-fixture-1', 'download-fixture-2'])
    })

    test('breaks listsAtLeastOneId with no id', () => {
      const event = new RestartDownloads({ ids: [] }, { sender: 'manager' })

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field: 'ids', rule: 'listsAtLeastOneId' }])
    })

    test('breaks listsAtLeastOneId without ids, which start as none', () => {
      const event = new RestartDownloads({}, { sender: 'manager' })

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field: 'ids', rule: 'listsAtLeastOneId' }])
    })

    test('breaks type for ids that are not a list', () => {
      const event = new RestartDownloads({ ids: 'download-fixture-1' }, { sender: 'manager' })

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field: 'ids', rule: 'type' }])
    })
  })
})
