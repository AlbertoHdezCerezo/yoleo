import { targetDefinition } from '../../../../../../src/lib/ui_framework/attributes/definitions/stimulus/target_definition.js'

describe('StimulusTargetDefinition', () => {
  describe('#acceptsMultipleValues', () => {
    test('is true: an element can be several targets of one controller', () => {
      expect(targetDefinition.acceptsMultipleValues).toBe(true)
    })
  })

  describe('#coerceValue', () => {
    test('returns the target name', () => {
      expect(targetDefinition.coerceValue('panel', 'data-yo-ui--disclosure-target')).toBe('panel')
    })
  })
})
