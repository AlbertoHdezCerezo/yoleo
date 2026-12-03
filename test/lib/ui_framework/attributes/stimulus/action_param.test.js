import { AttributeError } from '../../../../../src/lib/ui_framework/errors.js'
import { AttributeList } from '../../../../../src/lib/ui_framework/attributes/attribute_list.js'
import { StimulusActionParam } from '../../../../../src/lib/ui_framework/attributes/stimulus/action_param.js'

describe('StimulusActionParam', () => {
  describe('constructor', () => {
    test('checks the identifier and the name', () => {
      expect(() => new StimulusActionParam('List', 'id', 1)).toThrow(AttributeError)
      expect(() => new StimulusActionParam('yo-downloads--list', 'download_id', 1))
        .toThrow(AttributeError)
    })

    test('refuses a value Stimulus cannot read back', () => {
      expect(() => new StimulusActionParam('yo-downloads--list', 'id', undefined))
        .toThrow(AttributeError)
    })
  })

  describe('#domAttributeName', () => {
    test('is data-<identifier>-<name>-param, in kebab-case', () => {
      expect(new StimulusActionParam('yo-downloads--list', 'id', 'd-42').domAttributeName).toBe('data-yo-downloads--list-id-param')
      expect(new StimulusActionParam('yo-downloads--list', 'downloadId', 'd-42').domAttributeName)
        .toBe('data-yo-downloads--list-download-id-param')
    })
  })

  describe('#domAttributeValue', () => {
    test('is the value written so Stimulus reads it back', () => {
      expect(new StimulusActionParam('yo-downloads--list', 'id', 'd-42').domAttributeValue).toBe('d-42')
      expect(new StimulusActionParam('yo-downloads--list', 'id', '42').domAttributeValue).toBe('"42"')
    })
  })

  describe('#acceptsMultipleValuesInSameAttribute', () => {
    test('is false: a later action param with the same name replaces it', () => {
      expect(new StimulusActionParam('yo-downloads--list', 'id', 'd-42').acceptsMultipleValuesInSameAttribute).toBe(false)
    })

    test('so a later action param with the same name replaces the earlier one in an AttributeList', () => {
      const list = new AttributeList([
        new StimulusActionParam('yo-downloads--list', 'id', 'd-1'),
        new StimulusActionParam('yo-downloads--list', 'page', 2)
      ]).merge([new StimulusActionParam('yo-downloads--list', 'id', 'd-2')])

      expect(list.toObject()).toEqual({ 'data-yo-downloads--list-id-param': 'd-2', 'data-yo-downloads--list-page-param': '2' })
    })
  })

  describe('#combine', () => {
    test('replaces the action param already on the element', () => {
      expect(new StimulusActionParam('yo-downloads--list', 'id', 'd-2').combine('d-1')).toBe('d-2')
    })
  })
})
