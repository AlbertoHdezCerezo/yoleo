/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { UnderlineNavComponent } from '../../../../src/lib/ui_framework/components/underline_nav_component.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import * as Components from '../../../../src/app/components/index.js'

const tab = (label, count) => ({ slots: { default: label, ...(count === undefined ? {} : { counter: { values: { count } } }) } })
const panel = text => ({ slots: { default: text } })
const NAV = {
  id: 'download-nav',
  values: { label: 'Download' },
  slots: {
    tabs: [tab('Attempts', 3), tab('Details'), tab('Notes', 0)],
    panels: [panel('The attempts'), panel('The details'), panel('The notes')]
  }
}

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const tabsOf = element => [...element.querySelectorAll('[role="tab"]')]
const panelsOf = element => [...element.querySelectorAll('[role="tabpanel"]')]
const selectedOf = element => tabsOf(element).map(each => each.getAttribute('aria-selected'))
const shownOf = element => panelsOf(element).map(each => !each.hidden)

const press = (target, key, options = {}) => {
  const event = new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options })
  target.dispatchEvent(event)
  return event
}

describe('UnderlineNav', () => {
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('renders a tab list named by its label, then one panel per tab, in order', async () => {
      const { element } = await mount(UnderlineNavComponent, NAV)
      const tablist = element.querySelector('[role="tablist"]')

      expect(element.localName).toBe('div')
      expect(element.firstElementChild).toBe(tablist)
      expect(tablist.getAttribute('aria-label')).toBe('Download')
      expect(tabsOf(element).map(each => each.parentElement)).toEqual([tablist, tablist, tablist])
      expect(tabsOf(element).map(each => each.querySelector('span').textContent)).toEqual(['Attempts', 'Details', 'Notes'])
      expect(panelsOf(element).map(each => each.parentElement)).toEqual([element, element, element])
      expect(panelsOf(element).map(each => each.textContent)).toEqual(['The attempts', 'The details', 'The notes'])
    })

    test('each tab controls its panel, and each panel is labelled by its tab', async () => {
      const { element } = await mount(UnderlineNavComponent, NAV)
      const tabs = tabsOf(element)
      const panels = panelsOf(element)

      tabs.forEach((each, index) => {
        expect(each.getAttribute('aria-controls')).toBe(panels[index].id)
        expect(panels[index].getAttribute('aria-labelledby')).toBe(each.id)
      })
      expect(new Set([...tabs, ...panels].map(each => each.id)).size).toBe(6)
    })

    test('selects the first tab and shows its panel by default', async () => {
      const { element } = await mount(UnderlineNavComponent, NAV)

      expect(selectedOf(element)).toEqual(['true', 'false', 'false'])
      expect(shownOf(element)).toEqual([true, false, false])
    })

    test('starts on the tab at the selected position', async () => {
      const { element } = await mount(UnderlineNavComponent, { ...NAV, values: { label: 'Download', selected: 2 } })

      expect(selectedOf(element)).toEqual(['false', 'false', 'true'])
      expect(shownOf(element)).toEqual([false, false, true])
    })

    test('renders only as a div', () => {
      expect(() => UnderlineNavComponent.render({ ...NAV, tag: 'nav' })).toThrow(ArgumentError)
    })

    test.each([
      ['without a label', { values: {} }],
      ['with a blank label', { values: { label: '  ' } }],
      ['with fewer panels than tabs', { slots: { ...NAV.slots, panels: [panel('The attempts')] } }],
      ['with more panels than tabs', { slots: { tabs: [tab('Attempts')], panels: NAV.slots.panels } }],
      ['with a selected position past the last tab', { values: { label: 'Download', selected: 3 } }],
      ['with a negative selected position', { values: { label: 'Download', selected: -1 } }],
      ['with a selected position that is not whole', { values: { label: 'Download', selected: 0.5 } }]
    ])('%s, it is refused', (_, change) => {
      const error = errorFrom(() => UnderlineNavComponent.render({ ...NAV, ...change }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-ui--underline-nav')
    })

    test.each([['tabs'], ['panels']])('without %s, it is refused', (name) => {
      const error = errorFrom(() => UnderlineNavComponent.render({ ...NAV, slots: { ...NAV.slots, [name]: [] } }))

      expect(error).toBeInstanceOf(ArgumentError)
    })
  })

  describe('#choose', () => {
    test('a click on a tab selects it and shows its panel', async () => {
      const { element, component } = await mount(UnderlineNavComponent, NAV)

      tabsOf(element)[1].click()
      await nextTick()

      expect(component.selectedValue).toBe(1)
      expect(selectedOf(element)).toEqual(['false', 'true', 'false'])
      expect(shownOf(element)).toEqual([false, true, false])
    })

    test('a click on a tab\'s counter selects that tab', async () => {
      const { element, component } = await mount(UnderlineNavComponent, NAV)

      tabsOf(element)[2].querySelector('[data-component="ui--counter"]').click()
      await nextTick()

      expect(component.selectedValue).toBe(2)
    })

    test('a click on the tab list outside every tab changes nothing', async () => {
      const { element, component } = await mount(UnderlineNavComponent, { ...NAV, values: { label: 'Download', selected: 1 } })

      element.querySelector('[role="tablist"]').click()
      await nextTick()

      expect(component.selectedValue).toBe(1)
    })
  })

  describe('#navigate', () => {
    test.each([
      ['ArrowRight', 0, 1],
      ['ArrowRight', 2, 0],
      ['ArrowLeft', 1, 0],
      ['ArrowLeft', 0, 2],
      ['Home', 2, 0],
      ['End', 0, 2]
    ])('%s from tab %i selects and focuses tab %i', async (key, from, to) => {
      const { element, component } = await mount(UnderlineNavComponent, { ...NAV, values: { label: 'Download', selected: from } })
      const tabs = tabsOf(element)

      const event = press(tabs[from], key)
      await nextTick()

      expect(event.defaultPrevented).toBe(true)
      expect(component.selectedValue).toBe(to)
      expect(document.activeElement).toBe(tabs[to])
      expect(shownOf(element).indexOf(true)).toBe(to)
    })

    test.each([
      ['another key', 'ArrowDown', {}],
      ['an arrow with Alt', 'ArrowRight', { altKey: true }],
      ['an arrow with Control', 'ArrowRight', { ctrlKey: true }],
      ['an arrow with Meta', 'ArrowRight', { metaKey: true }]
    ])('%s changes nothing', async (_, key, options) => {
      const { element, component } = await mount(UnderlineNavComponent, NAV)

      const event = press(tabsOf(element)[0], key, options)
      await nextTick()

      expect(event.defaultPrevented).toBe(false)
      expect(component.selectedValue).toBe(0)
    })

    test('the selected tab is the only Tab stop, and it follows the keys', async () => {
      const { element } = await mount(UnderlineNavComponent, NAV)

      expect(tabsOf(element).map(each => each.tabIndex)).toEqual([0, -1, -1])
      press(tabsOf(element)[0], 'End')
      await nextTick()

      expect(tabsOf(element).map(each => each.tabIndex)).toEqual([-1, -1, 0])
    })
  })
})
