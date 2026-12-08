import { CloudStatusChanged, CONNECTED, NO_ACCESS } from '../../../../src/app/events/cloud/cloud_status_changed.js'

const brokenRules = event => event.errors.map(({ field, rule }) => ({ field, rule }))

describe('CloudStatusChanged', () => {
  describe('constructor', () => {
    test.each([CONNECTED, 'notConnected', NO_ACCESS])('accepts the state %s', state => {
      const event = new CloudStatusChanged({ state }, { sender: 'background' })

      expect(event.validate()).toBe(true)
      expect(event.state).toBe(state)
    })

    test('requires a state', () => {
      const event = new CloudStatusChanged({}, { sender: 'background' })

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field: 'state', rule: 'required' }])
    })

    test('refuses checking, which only a page shows while it waits', () => {
      const event = new CloudStatusChanged({ state: 'checking' }, { sender: 'background' })

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field: 'state', rule: 'in' }])
    })
  })
})
