import { ConfigurationsDeleted, DEFAULT_REASON } from '../../../../src/app/events/configurations/configurations_deleted.js'

const brokenRules = event => event.errors.map(({ field, rule }) => ({ field, rule }))

describe('ConfigurationsDeleted', () => {
  describe('constructor', () => {
    test('requires what succeeded and what failed', () => {
      const deleted = new ConfigurationsDeleted({ succeeded: null, failed: null }, { replyTo: 'trigger-id', sender: 'background' })

      expect(deleted.validate()).toBe(false)
      expect(brokenRules(deleted)).toEqual([
        { field: 'succeeded', rule: 'required' },
        { field: 'failed', rule: 'required' }
      ])
    })
  })

  describe('.fromMessage', () => {
    test('builds back what succeeded and what failed, with its reason', () => {
      const deleted = new ConfigurationsDeleted(
        { succeeded: ['c1'], failed: [{ id: 'c0', reason: DEFAULT_REASON }] },
        { replyTo: 'trigger-id', sender: 'background' }
      )

      const received = ConfigurationsDeleted.fromMessage(structuredClone(deleted.toMessage()), 'background')

      expect(received.errors).toEqual([])
      expect(received.succeeded).toEqual(['c1'])
      expect(received.failed).toEqual([{ id: 'c0', reason: DEFAULT_REASON }])
    })
  })
})
