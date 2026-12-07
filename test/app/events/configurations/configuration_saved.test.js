import { ConfigurationSaved } from '../../../../src/app/events/configurations/configuration_saved.js'

const brokenRules = event => event.errors.map(({ field, rule }) => ({ field, rule }))

describe('ConfigurationSaved', () => {
  describe('constructor', () => {
    test('requires its configuration', () => {
      const saved = new ConfigurationSaved({ configuration: null }, { replyTo: 'trigger-id', sender: 'background' })

      expect(saved.validate()).toBe(false)
      expect(brokenRules(saved)).toEqual([{ field: 'configuration', rule: 'required' }])
    })
  })

  describe('.fromMessage', () => {
    test('builds back the configuration it crossed with', () => {
      const configuration = { id: 'c1', kind: 'site', site: 'arxiv.org', folderPath: '/Papers', sizeLimit: null, acceptedFormats: ['pdf'] }
      const saved = new ConfigurationSaved({ configuration }, { replyTo: 'trigger-id', sender: 'background' })

      const received = ConfigurationSaved.fromMessage(structuredClone(saved.toMessage()), 'background')

      expect(received.errors).toEqual([])
      expect(received.configuration).toEqual(configuration)
    })
  })
})
