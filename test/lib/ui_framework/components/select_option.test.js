/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { SelectOptionComponent } from '../../../../src/lib/ui_framework/components/select_option_component.js'
import { html } from '../../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import * as Components from '../../../../src/app/components/index.js'

const GERMAN = { values: { value: 'de' }, slots: { default: 'Deutsch' } }

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

describe('SelectOption', () => {
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('renders an option with its value and its label, and no classes', async () => {
      const { element } = await mount(SelectOptionComponent, GERMAN)

      expect(element.localName).toBe('option')
      expect(element.getAttribute('value')).toBe('de')
      expect(element.textContent).toBe('Deutsch')
      expect(element.hasAttribute('lang')).toBe(false)
      expect(element.classList).toHaveLength(0)
    })

    test('lang marks a label in another language', async () => {
      const { element } = await mount(SelectOptionComponent, { ...GERMAN, values: { value: 'de', lang: 'de' } })

      expect(element.getAttribute('lang')).toBe('de')
    })

    test.each([
      ['its own value', 'de', true],
      ['another value', 'en', false],
      ['no value', '', false]
    ])('with %s chosen, selected is %p', async (_, chosen, selected) => {
      const { element } = await mount(SelectOptionComponent, { ...GERMAN, values: { value: 'de', chosen } })

      expect(element.hasAttribute('selected')).toBe(selected)
    })

    test.each([
      ['no value', { slots: { default: 'Deutsch' } }],
      ['no label', { values: { value: 'de' } }],
      ['a template as label', { values: { value: 'de' }, slots: { default: html`<b>Deutsch</b>` } }],
      ['another tag', { ...GERMAN, tag: 'li' }]
    ])('with %s, it is refused', (_, args) => {
      const error = errorFrom(() => SelectOptionComponent.render(args))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-ui--select-option')
    })
  })
})
