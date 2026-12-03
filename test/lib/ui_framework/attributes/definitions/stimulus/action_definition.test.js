import { AttributeError } from '../../../../../../src/lib/ui_framework/errors.js'
import { actionDefinition } from '../../../../../../src/lib/ui_framework/attributes/definitions/stimulus/action_definition.js'

const coerce = (fields) => actionDefinition.coerceValue(
  { event: 'click', identifier: 'yo-ui--button', method: 'press', options: [], ...fields },
  'data-action'
)

describe('StimulusActionDefinition', () => {
  describe('#acceptsMultipleValues', () => {
    test('is true: several actions share data-action', () => {
      expect(actionDefinition.acceptsMultipleValues).toBe(true)
    })
  })

  describe('#coerceValue', () => {
    test.each([
      [{}, 'click->yo-ui--button#press'],
      [{ event: 'keydown.enter', identifier: 'yo-ui--menu', method: 'choose', options: ['prevent'] }, 'keydown.enter->yo-ui--menu#choose:prevent'],
      [{ event: 'resize', target: 'window', identifier: 'yo-ui--panel', method: 'layout' }, 'resize@window->yo-ui--panel#layout'],
      [{ event: 'keyup.esc', target: 'document', method: 'close' }, 'keyup.esc@document->yo-ui--button#close'],
      [{ event: 'yo-ui--dialog:close', method: 'reset' }, 'yo-ui--dialog:close->yo-ui--button#reset'],
      [{ options: ['stop', 'once', '!passive'] }, 'click->yo-ui--button#press:stop:once:!passive']
    ])('writes %p as %p', (fields, descriptor) => {
      expect(coerce(fields)).toBe(descriptor)
    })

    test('checks the identifier', () => {
      expect(() => coerce({ identifier: 'Yo_UI-button' })).toThrow(AttributeError)
      expect(() => coerce({ identifier: undefined })).toThrow(AttributeError)
    })

    test.each(['click', 'DOMContentLoaded', 'yo-ui--dialog:close', 'yo-ui--dialog:closed-early'])('accepts the event %p', (event) => {
      expect(() => coerce({ event })).not.toThrow()
    })

    test.each(['', 'on click', 'click!', '1click', 'my-event', 'Yo:close', 'yo-ui--dialog:', 'yo-ui--dialog:close now', 'click.enter'])(
      'refuses the event %p', (event) => {
        expect(() => coerce({ event })).toThrow(AttributeError)
      }
    )

    test('refuses a missing event', () => {
      expect(() => coerce({ event: undefined })).toThrow(AttributeError)
    })

    test.each(['enter', 'esc', 'tab', 'space', 'up', 'page_down', 'a', '7', 'ctrl+a', 'meta+shift+z'])('accepts the key filter %p', (filter) => {
      expect(() => coerce({ event: `keydown.${filter}` })).not.toThrow()
      expect(() => coerce({ event: `keyup.${filter}` })).not.toThrow()
      expect(() => coerce({ event: `keypress.${filter}` })).not.toThrow()
    })

    test.each(['escape', 'f1', 'ctrl', 'ctrl+ctrl+a', 'cmd+a', 'a+b', ''])('refuses the key filter %p', (filter) => {
      expect(() => coerce({ event: `keydown.${filter}` })).toThrow(AttributeError)
    })

    test('allows window and document as global targets only', () => {
      expect(() => coerce({ target: 'window' })).not.toThrow()
      expect(() => coerce({ target: 'document' })).not.toThrow()
      expect(() => coerce({ target: 'body' })).toThrow(AttributeError)
    })

    test.each(['', '2go', 'go-now', 'go:now', 'go now', undefined])('refuses the method %p', (method) => {
      expect(() => coerce({ method })).toThrow(AttributeError)
    })

    test('refuses an unknown option', () => {
      expect(() => coerce({ options: ['quick'] })).toThrow(AttributeError)
    })

    test('names the attribute and the offending part on the error', () => {
      let error
      try { coerce({ options: ['quick'] }) } catch (caught) { error = caught }
      expect(error).toMatchObject({ attribute: 'data-action="click->yo-ui--button#press:quick"', value: 'quick' })
    })
  })
})
