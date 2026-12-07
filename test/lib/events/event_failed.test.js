import { EventFailed } from '../../../src/lib/events/index.js'

const context = { eventId: 'e2', replyTo: 'e1', sender: 'manager' }
const brokenRules = event => event.errors.map(({ field, rule }) => ({ field, rule }))

describe('EventFailed', () => {
  describe('#validate', () => {
    test('is true for an INTERNAL reason, in reply to an event', () => {
      const failed = new EventFailed({ reason: 'INTERNAL' }, context)

      expect(failed.reason).toBe('INTERNAL')
      expect(failed.validate()).toBe(true)
    })

    test('is true for a NO_REPLY reason, in reply to an event', () => {
      const failed = new EventFailed({ reason: 'NO_REPLY' }, context)

      expect(failed.validate()).toBe(true)
    })

    test('breaks in for any other reason', () => {
      const failed = new EventFailed({ reason: 'TIMEOUT' }, context)

      expect(failed.validate()).toBe(false)
      expect(brokenRules(failed)).toEqual([{ field: 'reason', rule: 'in' }])
    })

    test('breaks required without a reason', () => {
      const failed = new EventFailed({}, context)

      expect(failed.validate()).toBe(false)
      expect(brokenRules(failed)).toEqual([{ field: 'reason', rule: 'required' }])
    })

    test('breaks repliesToAnEvent when it replies to no event', () => {
      const failed = new EventFailed({ reason: 'INTERNAL' }, { ...context, replyTo: null })

      expect(failed.validate()).toBe(false)
      expect(brokenRules(failed)).toEqual([{ field: null, rule: 'repliesToAnEvent' }])
    })
  })
})
