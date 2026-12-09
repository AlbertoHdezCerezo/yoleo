/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { UnderlineNavTabComponent } from '../../../../src/lib/ui_framework/components/underline_nav_tab_component.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import * as Components from '../../../../src/app/components/index.js'

const ATTEMPTS = { slots: { default: 'Attempts' } }

describe('UnderlineNavTab', () => {
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('renders a button tab with its label', async () => {
      const { element } = await mount(UnderlineNavTabComponent, ATTEMPTS)

      expect(element.localName).toBe('button')
      expect(element.getAttribute('type')).toBe('button')
      expect(element.getAttribute('role')).toBe('tab')
      expect(element.textContent.trim()).toBe('Attempts')
    })

    test('is not selected by default: muted, out of the Tab order', async () => {
      const { element } = await mount(UnderlineNavTabComponent, ATTEMPTS)

      expect(element.getAttribute('aria-selected')).toBe('false')
      expect(element.tabIndex).toBe(-1)
      expect(element.dataset.selected).toBe('false')
      expect(element.classList).toContain('tw:text-ink-muted')
      expect(element.classList).not.toContain('tw:border-ink')
    })

    test('when selected: the ink underline and semibold weight, and a Tab stop', async () => {
      const { element } = await mount(UnderlineNavTabComponent, { ...ATTEMPTS, selected: true })

      expect(element.getAttribute('aria-selected')).toBe('true')
      expect(element.tabIndex).toBe(0)
      expect(element.dataset.selected).toBe('true')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:border-b-2', 'tw:border-ink', 'tw:text-ink', 'tw:font-semibold']))
      expect(element.classList).not.toContain('tw:text-ink-muted')
    })

    test('shows a Counter after its label, a count of 0 included', async () => {
      const { element } = await mount(UnderlineNavTabComponent, { slots: { default: 'Attempts', counter: { values: { count: 0 } } } })
      const [label, counter] = element.children

      expect(label.textContent).toBe('Attempts')
      expect(counter.dataset.component).toBe('ui--counter')
      expect(counter.textContent).toBe('0')
    })

    test('keeps a space between its label and its count, so its name reads "Attempts 3"', async () => {
      const { element } = await mount(UnderlineNavTabComponent, { slots: { default: 'Attempts', counter: { values: { count: 3 } } } })

      expect(element.textContent).toBe('Attempts 3')
    })

    test('without a counter, it shows its label alone', async () => {
      const { element } = await mount(UnderlineNavTabComponent, ATTEMPTS)

      expect(element.querySelector('[data-component="ui--counter"]')).toBeNull()
    })

    test('without a label, it is refused', () => {
      expect(() => UnderlineNavTabComponent.render({ slots: {} })).toThrow(ArgumentError)
    })

    test('renders only as a button', () => {
      expect(() => UnderlineNavTabComponent.render({ ...ATTEMPTS, tag: 'a' })).toThrow(ArgumentError)
    })
  })
})
