import { ConfigurationRefused } from '../../../../src/app/events/configurations/configuration_refused.js'
import { ValidationError } from '../../../../src/lib/declarations/index.js'

const brokenRules = event => event.errors.map(({ field, rule }) => ({ field, rule }))

describe('ConfigurationRefused', () => {
  describe('constructor', () => {
    test('requires its validation errors', () => {
      const refused = new ConfigurationRefused({ validationErrors: null }, { replyTo: 'trigger-id', sender: 'background' })

      expect(refused.validate()).toBe(false)
      expect(brokenRules(refused)).toEqual([{ field: 'validationErrors', rule: 'required' }])
    })
  })

  describe('.fromMessage', () => {
    test('builds back the validation errors it crossed with, as plain data', () => {
      const validationErrors = [new ValidationError({ owner: 'DownloadConfiguration', field: 'site', rule: 'siteIsUnique' }).toObject()]
      const refused = new ConfigurationRefused({ validationErrors }, { replyTo: 'trigger-id', sender: 'background' })

      const received = ConfigurationRefused.fromMessage(structuredClone(refused.toMessage()), 'background')

      expect(received.errors).toEqual([])
      expect(received.validationErrors).toEqual([{ owner: 'DownloadConfiguration', field: 'site', rule: 'siteIsUnique' }])
    })
  })
})
