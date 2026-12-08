/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { NavRailItemComponent } from '../../../../src/app/components/layout/nav_rail_item_component.js'
import { BaseComponent, html } from '../../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import { restorePopoverMethods, stubPopoverMethods } from '../../../support/popover.js'
import * as Components from '../../../../src/app/components/index.js'

const DOWNLOADS = { id: 'downloads', values: { label: 'Downloads', icon: 'list' }, attributes: { href: '#downloads' } }
const CURRENT_LOOK = ['tw:bg-sunk', 'tw:text-ink', 'tw:before:border-l-4', 'tw:before:border-ink']

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const iconOf = element => element.querySelector('[data-controller="yo-ui--icon"]')
const counterOf = element => element.querySelector('[data-controller="yo-ui--counter"]')
const tooltipOf = element => element.querySelector('[data-controller="yo-ui--tooltip"]')
const bubbleOf = element => element.querySelector('[role="tooltip"]')
// what aria-labelledby names the element with: the words of each element it points at, in order
const nameOf = element => element.getAttribute('aria-labelledby').split(' ')
  .map(id => document.getElementById(id).textContent.trim())
  .join(' ')

// A view that switches sections with a press, as a view without links would.
const presses = []
class Sections extends BaseComponent {
  static {
    this.identifier = 'yo-test--sections'
  }

  static template () {
    return html`${NavRailItemComponent.render({
      tag: 'button',
      values: { label: 'Downloads', icon: 'list' },
      actions: { press: this.boundMethodToChildComponent('showDownloads') }
    })}`
  }

  showDownloads () {
    presses.push('downloads')
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountAreas = async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(Sections.identifier, Sections)
  render(Sections.render(), container)
  await application.start()
  return container.querySelector('[data-controller="yo-layout--nav-rail-item"]')
}

beforeEach(stubPopoverMethods)
afterEach(restorePopoverMethods)
afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  presses.length = 0
})

describe('NavRailItem', () => {
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('renders a link to the section with its icon, named by a label tooltip to the right', async () => {
      const { element } = await mount(NavRailItemComponent, DOWNLOADS)

      expect(element.localName).toBe('a')
      expect(element.getAttribute('href')).toBe('#downloads')
      expect(element.hasAttribute('type')).toBe(false)
      expect(iconOf(element).getAttribute('data-yo-ui--icon-name-value')).toBe('list')
      expect(iconOf(element).dataset.size).toBe('large')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:w-full', 'tw:h-14']))
      expect(tooltipOf(element).getAttribute('data-yo-ui--tooltip-type-value')).toBe('label')
      expect(tooltipOf(element).getAttribute('data-yo-ui--tooltip-direction-value')).toBe('e')
      expect(bubbleOf(element).textContent.trim()).toBe('Downloads')
      expect(nameOf(element)).toBe('Downloads')
    })

    test('as a button, is of type button', async () => {
      const { element } = await mount(NavRailItemComponent, { tag: 'button', values: DOWNLOADS.values })

      expect(element.localName).toBe('button')
      expect(element.getAttribute('type')).toBe('button')
    })

    test('with a count above 0, shows a small primary Counter in the top right corner, said after the label', async () => {
      const { element } = await mount(NavRailItemComponent, { ...DOWNLOADS, values: { ...DOWNLOADS.values, count: 4 } })
      const counter = counterOf(element)

      expect(counter.dataset.size).toBe('small')
      expect(counter.dataset.variant).toBe('primary')
      expect([...counter.classList]).toEqual(expect.arrayContaining(['tw:absolute', 'tw:top-1.5', 'tw:right-1']))
      expect(counter.textContent.trim()).toBe('4')
      expect(nameOf(element)).toBe('Downloads 4')
    })

    test('with a count of 0, or none, shows no Counter', async () => {
      const { element: none } = await mount(NavRailItemComponent, DOWNLOADS)
      const { element: zero } = await mount(NavRailItemComponent, { ...DOWNLOADS, id: 'zero', values: { ...DOWNLOADS.values, count: 0 } })

      expect(counterOf(none)).toBeNull()
      expect(counterOf(zero)).toBeNull()
      expect(nameOf(zero)).toBe('Downloads')
    })

    test('current, is the page shown, filled and marked with the ink bar', async () => {
      const { element } = await mount(NavRailItemComponent, { ...DOWNLOADS, current: true })

      expect(element.getAttribute('aria-current')).toBe('page')
      expect(element.dataset.current).toBe('true')
      expect([...element.classList]).toEqual(expect.arrayContaining(CURRENT_LOOK))
    })

    test('not current, is muted, with no aria-current', async () => {
      const { element } = await mount(NavRailItemComponent, DOWNLOADS)

      expect(element.hasAttribute('aria-current')).toBe(false)
      expect(element.classList).toContain('tw:text-ink-muted')
      expect(element.classList).not.toContain('tw:bg-sunk')
    })

    test('without a label, raises an ArgumentError', () => {
      const error = errorFrom(() => NavRailItemComponent.render({ ...DOWNLOADS, values: { icon: 'list' } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-layout--nav-rail-item')
    })

    test('a link without an href raises an ArgumentError', () => {
      const error = errorFrom(() => NavRailItemComponent.render({ values: DOWNLOADS.values }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-layout--nav-rail-item')
    })

    test('without an icon, raises an ArgumentError', () => {
      const error = errorFrom(() => NavRailItemComponent.render({ ...DOWNLOADS, values: { label: 'Downloads' } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-layout--nav-rail-item')
    })
  })

  describe('#press', () => {
    test('runs the caller\'s method, also from a click on the icon', async () => {
      const element = await mountAreas()

      element.click()
      iconOf(element).dispatchEvent(new window.MouseEvent('click', { bubbles: true }))

      expect(presses).toEqual(['downloads', 'downloads'])
    })

    test('a click on the tooltip is no press', async () => {
      const element = await mountAreas()

      bubbleOf(element).click()

      expect(presses).toEqual([])
    })

    test('a click on a link\'s tooltip follows no link', async () => {
      const { element } = await mount(NavRailItemComponent, DOWNLOADS)
      const click = new window.MouseEvent('click', { bubbles: true, cancelable: true })

      bubbleOf(element).dispatchEvent(click)

      expect(click.defaultPrevented).toBe(true)
    })

    test('a click on a link itself follows it', async () => {
      const { element } = await mount(NavRailItemComponent, DOWNLOADS)
      const click = new window.MouseEvent('click', { bubbles: true, cancelable: true })

      iconOf(element).dispatchEvent(click)

      expect(click.defaultPrevented).toBe(false)
    })
  })
})
