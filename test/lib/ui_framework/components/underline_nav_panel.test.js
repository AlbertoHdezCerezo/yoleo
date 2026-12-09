/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { UnderlineNavPanelComponent } from '../../../../src/lib/ui_framework/components/underline_nav_panel_component.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import * as Components from '../../../../src/app/components/index.js'

const ATTEMPTS = { slots: { default: 'The attempts' } }

describe('UnderlineNavPanel', () => {
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('renders a tab panel with its content, a Tab stop of its own', async () => {
      const { element } = await mount(UnderlineNavPanelComponent, ATTEMPTS)

      expect(element.localName).toBe('div')
      expect(element.getAttribute('role')).toBe('tabpanel')
      expect(element.tabIndex).toBe(0)
      expect(element.textContent).toBe('The attempts')
    })

    test('is hidden by default', async () => {
      const { element } = await mount(UnderlineNavPanelComponent, ATTEMPTS)

      expect(element.hidden).toBe(true)
    })

    test('shows when shown', async () => {
      const { element } = await mount(UnderlineNavPanelComponent, { ...ATTEMPTS, values: { shown: true } })

      expect(element.hidden).toBe(false)
    })

    test('without content, it is refused', () => {
      expect(() => UnderlineNavPanelComponent.render({ slots: {} })).toThrow(ArgumentError)
    })

    test('renders only as a div', () => {
      expect(() => UnderlineNavPanelComponent.render({ ...ATTEMPTS, tag: 'section' })).toThrow(ArgumentError)
    })
  })
})
