import { DownloadsUpdated } from '../../../../src/app/events/downloads/downloads_updated.js'

const brokenRules = event => event.errors.map(({ field, rule }) => ({ field, rule }))

const context = { replyTo: 'trigger-event-fixture', sender: 'background' }

describe('DownloadsUpdated', () => {
  describe('constructor', () => {
    test('is valid with the ids done and the failures', () => {
      const event = new DownloadsUpdated({ succeeded: ['download-fixture-1'], failed: [{ id: 'download-fixture-2', reason: 'NOT_FOUND' }] }, context)

      expect(event.validate()).toBe(true)
      expect(event.succeeded).toEqual(['download-fixture-1'])
      expect(event.failed).toEqual([{ id: 'download-fixture-2', reason: 'NOT_FOUND' }])
    })

    test('is valid when nothing was done', () => {
      expect(new DownloadsUpdated({ succeeded: [], failed: [] }, context).validate()).toBe(true)
    })

    test.each(['succeeded', 'failed'])('breaks type for a %s that is not a list', field => {
      const event = new DownloadsUpdated({ succeeded: [], failed: [], [field]: 'download-fixture-1' }, context)

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field, rule: 'type' }])
    })
  })
})
