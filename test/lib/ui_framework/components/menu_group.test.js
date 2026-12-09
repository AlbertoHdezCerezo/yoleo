/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { MenuGroupComponent } from '../../../../src/lib/ui_framework/components/menu_group_component.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import * as Components from '../../../../src/app/components/index.js'

const ITEMS = [{ slots: { default: 'Any time' } }, { slots: { default: 'Last 7 days' } }]

const itemsOf = element => [...element.querySelectorAll('[data-controller="yo-ui--menu-item"]')]

describe('MenuGroup', () => {
  beforeAll(() => register(new Application(), Components))

  describe('constructor', () => {
    test('without items raises an ArgumentError', () => {
      expect(() => MenuGroupComponent.render({ slots: { items: [] } })).toThrow(ArgumentError)
    })
  })

  describe('.render', () => {
    test('an untitled group adds no role: its items sit straight in the menu', async () => {
      const { element } = await mount(MenuGroupComponent, { slots: { items: ITEMS } })

      expect(element.getAttribute('role')).toBe('none')
      expect(element.querySelector('[role="group"]')).toBeNull()
      expect(itemsOf(element).map(item => item.parentElement)).toEqual([element, element])
    })

    test('a titled group puts its items in a group named by the title', async () => {
      const { element } = await mount(MenuGroupComponent, { slots: { title: 'When', items: ITEMS } })
      const group = element.querySelector('[role="group"]')
      const title = document.getElementById(group.getAttribute('aria-labelledby'))

      expect(title.textContent).toBe('When')
      expect(title.getAttribute('aria-hidden')).toBe('true')
      expect([...title.classList]).toEqual(expect.arrayContaining(['tw:uppercase', 'tw:text-hint']))
      expect(itemsOf(element).map(item => item.parentElement)).toEqual([group, group])
    })

    test.each([
      ['none', 'menuitem'],
      ['single', 'menuitemradio'],
      ['multiple', 'menuitemcheckbox']
    ])('the %s selection variant makes its items %s', async (selectionVariant, role) => {
      const { element } = await mount(MenuGroupComponent, { values: { selectionVariant }, slots: { items: ITEMS } })

      expect(itemsOf(element).map(item => item.getAttribute('role'))).toEqual([role, role])
    })

    test('refuses an unknown selection variant', () => {
      expect(() => MenuGroupComponent.render({ values: { selectionVariant: 'some' }, slots: { items: ITEMS } })).toThrow(ArgumentError)
    })
  })
})
