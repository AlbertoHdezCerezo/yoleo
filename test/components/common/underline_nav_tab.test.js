/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { UnderlineNavTabController } from '../../../src/components/common/underline_nav_tab_controller.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import * as Components from '../../../src/components/index.js'

const ATTEMPTS = { slots: { default: 'Attempts' } }

describe('UnderlineNavTab', () => {
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('renders a button tab with its label', async () => {
      const { element } = await mount(UnderlineNavTabController, ATTEMPTS)

      expect(element.localName).toBe('button')
      expect(element.getAttribute('type')).toBe('button')
      expect(element.getAttribute('role')).toBe('tab')
      expect(element.textContent.trim()).toBe('Attempts')
    })

    test('is not selected by default: muted, out of the Tab order', async () => {
      const { element } = await mount(UnderlineNavTabController, ATTEMPTS)

      expect(element.getAttribute('aria-selected')).toBe('false')
      expect(element.tabIndex).toBe(-1)
      expect(element.dataset.selected).toBe('false')
      expect(element.classList).toContain('tw:text-ink-muted')
      expect(element.classList).not.toContain('tw:border-ink')
    })

    test('when selected: the ink underline and semibold weight, and a Tab stop', async () => {
      const { element } = await mount(UnderlineNavTabController, { ...ATTEMPTS, selected: true })

      expect(element.getAttribute('aria-selected')).toBe('true')
      expect(element.tabIndex).toBe(0)
      expect(element.dataset.selected).toBe('true')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:border-b-2', 'tw:border-ink', 'tw:text-ink', 'tw:font-semibold']))
      expect(element.classList).not.toContain('tw:text-ink-muted')
    })

    test('shows a Counter after its label, a count of 0 included', async () => {
      const { element } = await mount(UnderlineNavTabController, { slots: { default: 'Attempts', counter: { values: { count: 0 } } } })
      const [label, counter] = element.children

      expect(label.textContent).toBe('Attempts')
      expect(counter.dataset.component).toBe('common--counter')
      expect(counter.textContent).toBe('0')
    })

    test('keeps a space between its label and its count, so its name reads "Attempts 3"', async () => {
      const { element } = await mount(UnderlineNavTabController, { slots: { default: 'Attempts', counter: { values: { count: 3 } } } })

      expect(element.textContent).toBe('Attempts 3')
    })

    test('without a counter, it shows its label alone', async () => {
      const { element } = await mount(UnderlineNavTabController, ATTEMPTS)

      expect(element.querySelector('[data-component="common--counter"]')).toBeNull()
    })

    test('without a label, it is refused', () => {
      expect(() => UnderlineNavTabController.render({ slots: {} })).toThrow(ArgumentError)
    })

    test('renders only as a button', () => {
      expect(() => UnderlineNavTabController.render({ ...ATTEMPTS, tag: 'a' })).toThrow(ArgumentError)
    })
  })
})
