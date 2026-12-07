import { DeleteConfigurations } from '../../../../src/app/events/configurations/delete_configurations.js'

const brokenRules = event => event.errors.map(({ field, rule }) => ({ field, rule }))

describe('DeleteConfigurations', () => {
  describe('constructor', () => {
    test('requires its ids', () => {
      const deletion = new DeleteConfigurations({ ids: null }, { sender: 'popup' })

      expect(deletion.validate()).toBe(false)
      expect(brokenRules(deletion)).toEqual([{ field: 'ids', rule: 'required' }])
    })

    test('requires at least one id', () => {
      const deletion = new DeleteConfigurations({ ids: [] }, { sender: 'popup' })

      expect(deletion.validate()).toBe(false)
      expect(brokenRules(deletion)).toEqual([{ field: 'ids', rule: 'idsAreNotEmpty' }])
    })
  })

  describe('.fromMessage', () => {
    test('builds back the ids it crossed with', () => {
      const deletion = new DeleteConfigurations({ ids: ['c1', 'c2'] }, { sender: 'popup' })

      const received = DeleteConfigurations.fromMessage(structuredClone(deletion.toMessage()), 'popup')

      expect(received.errors).toEqual([])
      expect(received.ids).toEqual(['c1', 'c2'])
    })
  })
})
