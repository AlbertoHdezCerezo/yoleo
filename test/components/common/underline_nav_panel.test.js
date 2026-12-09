/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { UnderlineNavPanelController } from '../../../src/components/common/underline_nav_panel_controller.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import * as Components from '../../../src/components/index.js'

const ATTEMPTS = { slots: { default: 'The attempts' } }

describe('UnderlineNavPanel', () => {
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('renders a tab panel with its content, a Tab stop of its own', async () => {
      const { element } = await mount(UnderlineNavPanelController, ATTEMPTS)

      expect(element.localName).toBe('div')
      expect(element.getAttribute('role')).toBe('tabpanel')
      expect(element.tabIndex).toBe(0)
      expect(element.textContent).toBe('The attempts')
    })

    test('is hidden by default', async () => {
      const { element } = await mount(UnderlineNavPanelController, ATTEMPTS)

      expect(element.hidden).toBe(true)
    })

    test('shows when shown', async () => {
      const { element } = await mount(UnderlineNavPanelController, { ...ATTEMPTS, values: { shown: true } })

      expect(element.hidden).toBe(false)
    })

    test('without content, it is refused', () => {
      expect(() => UnderlineNavPanelController.render({ slots: {} })).toThrow(ArgumentError)
    })

    test('renders only as a div', () => {
      expect(() => UnderlineNavPanelController.render({ ...ATTEMPTS, tag: 'section' })).toThrow(ArgumentError)
    })
  })
})
