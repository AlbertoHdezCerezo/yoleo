/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import * as Common from '../../../src/components/common/index.js'
import { IconButtonController } from '../../../src/components/common/icon_button_controller.js'
import { BaseComponent, html, StimulusValueTypes } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import { openPopovers, restorePopoverMethods, stubPopoverMethods } from '../../support/popover.js'
import * as Components from '../../../src/components/index.js'

const PAUSE = { values: { label: 'Pause' }, slots: { icon: { values: { name: 'pause' } } } }

// each size's square: its width, the height it shares with Button, no horizontal padding
const SQUARE_LOOK = {
  xsmall: ['tw:data-[size=xsmall]:w-6', 'tw:h-6', 'tw:data-[size=xsmall]:px-0'],
  small: ['tw:data-[size=small]:w-7.5', 'tw:h-7.5', 'tw:data-[size=small]:px-0'],
  medium: ['tw:data-[size=medium]:w-9.5', 'tw:h-9.5', 'tw:data-[size=medium]:px-0'],
  large: ['tw:data-[size=large]:w-11', 'tw:h-11', 'tw:data-[size=large]:px-0']
}
const VARIANT_LOOK = {
  default: ['tw:bg-surface', 'tw:text-ink', 'tw:border-edge'],
  primary: ['tw:bg-ink', 'tw:text-on-ink', 'tw:border-edge'],
  danger: ['tw:bg-danger', 'tw:text-danger-on', 'tw:border-danger'],
  invisible: ['tw:bg-transparent', 'tw:text-ink', 'tw:border-transparent', 'tw:not-data-[inactive=true]:active:bg-track']
}

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const iconOf = element => element.querySelector(':scope > [data-controller="yo-common--icon"]')
const tooltipOf = element => element.querySelector('[data-controller="yo-common--tooltip"]')
const bubbleOf = element => element.querySelector('[role="tooltip"]')
const liveRegionOf = element => element.querySelector('[aria-live]')

// A row with a pause action, as the downloads list will have.
const pressed = []
class Row extends BaseComponent {
  static {
    this.identifier = 'yo-test--row'
    this.value('inactive', StimulusValueTypes.Boolean)
    this.value('loading', StimulusValueTypes.Boolean)
  }

  static template () {
    return html`${IconButtonController.render({
      ...PAUSE,
      variant: 'invisible',
      size: 'small',
      inactive: this.inactive,
      loading: this.loading,
      values: { ...PAUSE.values, loadingAnnouncement: 'Pausing' },
      actions: { press: this.boundMethodToChildComponent('pause') }
    })}`
  }

  pause () {
    pressed.push('pause')
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const rows = []
const mountRow = async (values = {}) => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  rows.push({ application, container })
  register(application, Components)
  application.register(Row.identifier, Row)
  render(Row.render({ values }), container)
  await application.start()
  const row = application.getControllerForElementAndIdentifier(container.firstElementChild, Row.identifier)
  return { element: container.querySelector('button'), row }
}
beforeEach(stubPopoverMethods)
afterEach(restorePopoverMethods)
afterEach(() => {
  rows.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  pressed.length = 0
})

describe('IconButton', () => {
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('renders a square button of type button with the icon centred, hidden from screen readers, and no text of its own', async () => {
      const { element } = await mount(IconButtonController, PAUSE)

      expect(element.localName).toBe('button')
      expect(element.getAttribute('type')).toBe('button')
      expect({ ...element.dataset }).toEqual(expect.objectContaining({ variant: 'default', size: 'medium', loading: 'false', inactive: 'false' }))
      expect([...element.classList]).toEqual(expect.arrayContaining([...VARIANT_LOOK.default, ...SQUARE_LOOK.medium, 'tw:justify-center']))
      expect(iconOf(element).getAttribute('data-yo-common--icon-name-value')).toBe('pause')
      expect(iconOf(element).getAttribute('aria-hidden')).toBe('true')
      expect(element.hasAttribute('aria-disabled')).toBe(false)
    })

    test('is named by a label tooltip inside it, whose bubble shows the label, from the caller\'s id', async () => {
      const { element } = await mount(IconButtonController, { ...PAUSE, id: 'pause-paper' })

      expect(tooltipOf(element).id).toBe('pause-paper-tooltip')
      expect(tooltipOf(element).getAttribute('data-yo-common--tooltip-type-value')).toBe('label')
      expect(tooltipOf(element).classList).toContain('tw:cursor-default')
      expect(bubbleOf(element).id).toBe('pause-paper-tooltip-bubble')
      expect(bubbleOf(element).textContent).toBe('Pause')
      expect(element.getAttribute('aria-labelledby')).toBe('pause-paper-tooltip-bubble')
      expect(element.hasAttribute('aria-label')).toBe(false)
      expect(element.hasAttribute('aria-describedby')).toBe(false)
    })

    test('without an id, points at the bubble from the generated id', async () => {
      const { element } = await mount(IconButtonController, PAUSE)

      expect(element.id).toMatch(/^yo-common--icon-button-\d+$/)
      expect(element.getAttribute('aria-labelledby')).toBe(`${element.id}-tooltip-bubble`)
      expect(bubbleOf(element).id).toBe(`${element.id}-tooltip-bubble`)
    })

    test('with a tooltip, is named by its label and described by the tooltip, which shows the description', async () => {
      const { element } = await mount(IconButtonController, {
        id: 'retry-paper',
        values: { label: 'Try again' },
        slots: { icon: { values: { name: 'retry' } }, tooltip: 'Starts a new attempt from the beginning' }
      })

      expect(element.getAttribute('aria-label')).toBe('Try again')
      expect(element.getAttribute('aria-describedby')).toBe('retry-paper-tooltip-bubble')
      expect(element.hasAttribute('aria-labelledby')).toBe(false)
      expect(tooltipOf(element).getAttribute('data-yo-common--tooltip-type-value')).toBe('description')
      expect(bubbleOf(element).id).toBe('retry-paper-tooltip-bubble')
      expect(bubbleOf(element).textContent).toBe('Starts a new attempt from the beginning')
    })

    test.each([
      ['the label tooltip', {}],
      ['a description tooltip', { slots: { ...PAUSE.slots, tooltip: 'Stops after this page' } }]
    ])('opens %s in the tooltip direction, south by default', async (_, args) => {
      const { element: south } = await mount(IconButtonController, { ...PAUSE, ...args })
      const { element: north } = await mount(IconButtonController, { ...PAUSE, ...args, values: { ...PAUSE.values, tooltipDirection: 'n' } })

      expect(tooltipOf(south).getAttribute('data-yo-common--tooltip-direction-value')).toBe('s')
      expect(tooltipOf(north).getAttribute('data-yo-common--tooltip-direction-value')).toBe('n')
    })

    test.each(Object.keys(SQUARE_LOOK))('the %s size is a square with no horizontal padding', async (size) => {
      const { element } = await mount(IconButtonController, { ...PAUSE, size })

      expect(element.dataset.size).toBe(size)
      expect([...element.classList]).toEqual(expect.arrayContaining(SQUARE_LOOK[size]))
    })

    test.each(Object.keys(VARIANT_LOOK))('the %s variant adds Button\'s classes for it', async (variant) => {
      const { element } = await mount(IconButtonController, { ...PAUSE, variant })

      expect(element.dataset.variant).toBe(variant)
      expect([...element.classList]).toEqual(expect.arrayContaining(VARIANT_LOOK[variant]))
    })

    test('passes the caller\'s ARIA for a menu it opens', async () => {
      const { element } = await mount(IconButtonController, {
        values: { label: 'More actions' },
        slots: { icon: { values: { name: 'more' } } },
        aria: { haspopup: 'menu', expanded: false }
      })

      expect(element.getAttribute('aria-haspopup')).toBe('menu')
      expect(element.getAttribute('aria-expanded')).toBe('false')
    })

    test('tag a with an href renders a link with no type', async () => {
      const { element } = await mount(IconButtonController, {
        ...PAUSE,
        tag: 'a',
        values: { label: 'Open in Documents' },
        slots: { icon: { values: { name: 'external' } } },
        attributes: { href: 'https://example.com/documents' }
      })

      expect(element.localName).toBe('a')
      expect(element.getAttribute('href')).toBe('https://example.com/documents')
      expect(element.hasAttribute('type')).toBe(false)
    })

    test('its label tooltip opens on keyboard focus', async () => {
      const { element } = await mount(IconButtonController, PAUSE)

      element.focus()

      expect(openPopovers()).toEqual([bubbleOf(element)])
    })

    test('inactive, writes aria-disabled, never disabled, and stays focusable', async () => {
      const { element } = await mount(IconButtonController, { ...PAUSE, inactive: true })
      element.focus()

      expect(element.classList).toContain('tw:data-[inactive=true]:bg-page')
      expect(element.getAttribute('aria-disabled')).toBe('true')
      expect(element.hasAttribute('disabled')).toBe(false)
      expect(document.activeElement).toBe(element)
    })

    test('loading, shows the spinner in place of the icon, keeps its name and announces the words', async () => {
      const { element } = await mount(IconButtonController, { ...PAUSE, loading: true, values: { ...PAUSE.values, loadingAnnouncement: 'Pausing' } })

      expect(element.firstElementChild.dataset.controller).toBe('yo-common--spinner')
      expect(iconOf(element)).toBeNull()
      expect(bubbleOf(element).textContent).toBe('Pause')
      expect(liveRegionOf(element).textContent).toBe('Pausing')
      expect(element.getAttribute('aria-disabled')).toBe('true')
    })

    // built in the test: components render only once registered; the error names the Icon, as in Button
    test.each([
      ['an icon name outside the set', () => ({ values: { name: 'rocket' } })],
      ['text', () => 'pause'],
      ['another component', () => Common.Counter.render({ values: { count: 2 } })]
    ])('refuses %s as the icon', (_, iconFor) => {
      const icon = iconFor()

      expect(() => IconButtonController.render({ ...PAUSE, slots: { icon } })).toThrow(ArgumentError)
    })

    test.each([
      ['no label', () => ({ slots: PAUSE.slots })],
      ['no icon', () => ({ values: PAUSE.values })],
      ['a tooltip direction outside the set', () => ({ ...PAUSE, values: { ...PAUSE.values, tooltipDirection: 'up' } })],
      ['a text label slot', () => ({ ...PAUSE, slots: { ...PAUSE.slots, default: 'Pause' } })],
      ['a leading visual', () => ({ ...PAUSE, slots: { ...PAUSE.slots, leadingVisual: { values: { name: 'download' } } } })],
      ['a trailing visual', () => ({ ...PAUSE, slots: { ...PAUSE.slots, trailingVisual: { values: { name: 'external' } } } })],
      ['a trailing action', () => ({ ...PAUSE, trailingAction: true })],
      ['a count', () => ({ ...PAUSE, values: { ...PAUSE.values, count: 3 } })],
      ['content aligned to the start', () => ({ ...PAUSE, alignContent: 'start' })],
      ['block', () => ({ ...PAUSE, block: true })],
      ['a link without an href', () => ({ ...PAUSE, tag: 'a' })],
      ['an inactive link', () => ({ ...PAUSE, tag: 'a', attributes: { href: 'https://example.com' }, inactive: true })],
      ['inactive and loading', () => ({ ...PAUSE, inactive: true, loading: true })]
    ])('refuses %s', (_, argsFor) => {
      const args = argsFor()
      const error = errorFrom(() => IconButtonController.render(args))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--icon-button')
    })

    test('is exported by the common index', () => {
      expect(Common.IconButton).toBe(IconButtonController)
    })
  })

  describe('#press', () => {
    test('reaches the caller\'s method, also from a click on the icon', async () => {
      const { element } = await mountRow()

      element.click()
      iconOf(element).dispatchEvent(new window.MouseEvent('click', { bubbles: true }))

      expect(pressed).toEqual(['pause', 'pause'])
    })

    test.each([
      ['inactive', { inactive: true }],
      ['loading', { loading: true }]
    ])('%s, never reaches the caller\'s method', async (_, values) => {
      const { element } = await mountRow(values)

      element.click()

      expect(pressed).toEqual([])
    })

    test('a click on its tooltip never reaches the caller\'s method', async () => {
      const { element } = await mountRow()

      bubbleOf(element).click()

      expect(pressed).toEqual([])
    })
  })

  describe('#loadingValue', () => {
    test('when the caller starts loading, the live region already there gets the announcement', async () => {
      const { element, row } = await mountRow()
      const liveRegion = liveRegionOf(element)

      row.loadingValue = true
      await nextTick()

      expect(liveRegionOf(element)).toBe(liveRegion)
      expect(liveRegion.textContent).toBe('Pausing')
      expect(element.firstElementChild.dataset.controller).toBe('yo-common--spinner')
    })
  })
})
