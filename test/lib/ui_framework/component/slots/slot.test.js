/**
 * @jest-environment jsdom
 */
import { html, nothing } from 'lit-html'
import { Slot } from '../../../../../src/lib/ui_framework/component/slots/slot.js'

describe('Slot', () => {
  describe('#hasContent', () => {
    test.each([
      ['text', 'Download'],
      ['a template', html`<strong>Download</strong>`],
      ['an empty string', '']
    ])('is true for %s', (_, content) => {
      expect(new Slot(content).hasContent).toBe(true)
    })

    test.each([
      ['nothing passed', undefined],
      ['null', null],
      ['lit\'s nothing, a parent passing on its own empty slot', nothing]
    ])('is false for %s', (_, content) => {
      expect(new Slot(content).hasContent).toBe(false)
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
})
