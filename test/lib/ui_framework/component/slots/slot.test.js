/**
 * @jest-environment jsdom
 */
import { html, nothing, render } from 'lit-html'
import { Slot } from '../../../../../src/lib/ui_framework/component/slots/slot.js'
import { ArgumentError } from '../../../../../src/lib/ui_framework/errors.js'

describe('Slot', () => {
  describe('#filled', () => {
    test.each([
      ['text', 'Download'],
      ['a template', html`<strong>Download</strong>`],
      ['an empty string', '']
    ])('is true for %s', (_, content) => {
      expect(new Slot(content).filled).toBe(true)
    })

    test.each([
      ['nothing passed', undefined],
      ['null', null],
      ['lit\'s nothing, a parent passing on its own empty slot', nothing]
    ])('is false for %s', (_, content) => {
      expect(new Slot(content).filled).toBe(false)
    })
  })

  describe('#render', () => {
    test('is the content', () => {
      const label = html`<strong>Download</strong>`

      expect(new Slot(label).render()).toBe(label)
    })

    test('is lit\'s nothing when empty', () => {
      expect(new Slot(undefined).render()).toBe(nothing)
    })
  })

  describe('#toString', () => {
    test('raises, so a template that places the slot without .render() fails', () => {
      expect(() => render(html`${new Slot('Download')}`, document.createElement('div'))).toThrow(ArgumentError)
    })
  })
})
