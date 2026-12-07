import { SaveConfiguration } from '../../../../src/app/events/configurations/save_configuration.js'

const brokenRules = event => event.errors.map(({ field, rule }) => ({ field, rule }))

describe('SaveConfiguration', () => {
  describe('constructor', () => {
    test('requires its configuration', () => {
      const save = new SaveConfiguration({ configuration: null }, { sender: 'popup' })

      expect(save.validate()).toBe(false)
      expect(brokenRules(save)).toEqual([{ field: 'configuration', rule: 'required' }])
    })
  })

  describe('.fromMessage', () => {
    test('builds back the configuration it crossed with', () => {
      const configuration = { kind: 'site', site: 'arxiv.org', folderPath: '/Papers', acceptedFormats: ['pdf'] }
      const save = new SaveConfiguration({ configuration }, { sender: 'popup' })

      const received = SaveConfiguration.fromMessage(structuredClone(save.toMessage()), 'popup')

      expect(received.errors).toEqual([])
      expect(received.configuration).toEqual(configuration)
    })
  })
})
