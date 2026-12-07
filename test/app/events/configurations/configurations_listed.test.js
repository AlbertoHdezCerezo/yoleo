import { ConfigurationsListed } from '../../../../src/app/events/configurations/configurations_listed.js'

const brokenRules = event => event.errors.map(({ field, rule }) => ({ field, rule }))

describe('ConfigurationsListed', () => {
  describe('constructor', () => {
    test('requires its configurations', () => {
      const listed = new ConfigurationsListed({ configurations: null }, { replyTo: 'trigger-id', sender: 'background' })

      expect(listed.validate()).toBe(false)
      expect(brokenRules(listed)).toEqual([{ field: 'configurations', rule: 'required' }])
    })
  })

  describe('.fromMessage', () => {
    test('builds back the configurations it crossed with', () => {
      const configurations = [{ id: 'c1', kind: 'default', site: null, folderPath: '/YoLeo', sizeLimit: null, acceptedFormats: null }]
      const listed = new ConfigurationsListed({ configurations }, { replyTo: 'trigger-id', sender: 'background' })

      const received = ConfigurationsListed.fromMessage(structuredClone(listed.toMessage()), 'background')

      expect(received.errors).toEqual([])
      expect(received.configurations).toEqual(configurations)
    })
  })
})
