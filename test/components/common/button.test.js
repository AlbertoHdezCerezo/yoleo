/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import * as Common from '../../../src/components/common/index.js'
import { ButtonController } from '../../../src/components/common/button_controller.js'
import { BaseComponent, html, StimulusValueTypes } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import * as Components from '../../../src/components/index.js'

const LABEL = { slots: { default: 'Download' } }

const BASE_LOOK = ['tw:inline-flex', 'tw:items-center', 'tw:whitespace-nowrap', 'tw:cursor-pointer', 'tw:font-ui',
  'tw:font-semibold', 'tw:border', 'tw:focus-visible:outline']
const VARIANT_LOOK = {
  default: ['tw:bg-surface', 'tw:text-ink', 'tw:border-edge'],
  primary: ['tw:bg-ink', 'tw:text-on-ink', 'tw:border-edge'],
  danger: ['tw:bg-danger', 'tw:text-danger-on', 'tw:border-danger', 'tw:focus-visible:outline-danger'],
  invisible: ['tw:bg-transparent', 'tw:text-ink', 'tw:border-transparent', 'tw:not-data-[inactive=true]:hover:not-active:bg-sunk',
    'tw:not-data-[inactive=true]:active:bg-track']
}
// [height, minimum width] first: the button is never narrower than it is tall
const SIZE_LOOK = {
  small: ['tw:h-7.5', 'tw:min-w-7.5', 'tw:px-2.5', 'tw:text-[13px]', 'tw:not-data-[variant=invisible]:not-data-[inactive=true]:shadow-hard-sm'],
  medium: ['tw:h-9.5', 'tw:min-w-9.5', 'tw:px-3.5', 'tw:text-sm', 'tw:not-data-[variant=invisible]:not-data-[inactive=true]:shadow-hard'],
  large: ['tw:h-11', 'tw:min-w-11', 'tw:px-4.5', 'tw:text-[15px]', 'tw:not-data-[variant=invisible]:not-data-[inactive=true]:shadow-hard']
}
const INACTIVE_LOOK = ['tw:data-[inactive=true]:bg-page', 'tw:data-[inactive=true]:text-hint',
  'tw:data-[inactive=true]:border-line', 'tw:data-[inactive=true]:cursor-not-allowed']

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const childrenNamed = (element, identifier) => [...element.children].filter(child => child.dataset.controller === identifier)
const iconsOf = element => childrenNamed(element, 'yo-common--icon')
const labelOf = element => element.querySelector(':scope > span:not([data-controller]):not([aria-live])')
const liveRegionOf = element => element.querySelector('[aria-live]')
const counterOf = element => element.querySelector('[data-controller="yo-common--counter"]')
const actionOf = element => [...element.children].find(child => child.querySelector?.('[data-yo-common--icon-name-value="chevron-down"]'))

// A view that starts something when its button is pressed, as the popup's views will.
const pressed = []
class Downloads extends BaseComponent {
  static {
    this.identifier = 'yo-test--downloads'
    this.value('inactive', StimulusValueTypes.Boolean)
    this.value('loading', StimulusValueTypes.Boolean)
    this.value('tooltip', StimulusValueTypes.String)
  }

  static template () {
    return html`${ButtonController.render({
      inactive: this.inactive,
      loading: this.loading,
      values: { loadingAnnouncement: 'Sending to your reMarkable' },
      slots: { default: 'Download', leadingVisual: { values: { name: 'download' } }, ...(this.tooltip && { tooltip: this.tooltip }) },
      actions: { press: this.boundMethodToChildComponent('start') }
    })}`
  }

  start () {
    pressed.push('start')
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountDownloads = async (values = {}) => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(Downloads.identifier, Downloads)
  render(Downloads.render({ values }), container)
  await application.start()
  const view = application.getControllerForElementAndIdentifier(container.firstElementChild, Downloads.identifier)
  return { element: container.querySelector('button'), view }
}
afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  pressed.length = 0
})

describe('Button', () => {
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('renders a button of type button, with the default look and every variant\'s data attribute', async () => {
      const { element } = await mount(ButtonController, LABEL)

      expect(element.localName).toBe('button')
      expect(element.getAttribute('type')).toBe('button')
      expect([...element.classList]).toEqual(expect.arrayContaining([...BASE_LOOK, ...VARIANT_LOOK.default, ...SIZE_LOOK.medium]))
      expect({ ...element.dataset }).toEqual(expect.objectContaining({
        variant: 'default',
        size: 'medium',
        alignContent: 'center',
        block: 'false',
        trailingAction: 'false',
        loading: 'false',
        inactive: 'false'
      }))
      expect(element.hasAttribute('aria-disabled')).toBe(false)
      expect(labelOf(element).textContent).toBe('Download')
    })

    test.each(Object.keys(VARIANT_LOOK))('the %s variant adds its classes and only its own', async (variant) => {
      const { element } = await mount(ButtonController, { ...LABEL, variant })
      const othersOnly = Object.entries(VARIANT_LOOK)
        .filter(([name]) => name !== variant)
        .flatMap(([, classes]) => classes)
        .filter(name => !VARIANT_LOOK[variant].includes(name))

      expect(element.dataset.variant).toBe(variant)
      expect([...element.classList]).toEqual(expect.arrayContaining(VARIANT_LOOK[variant]))
      othersOnly.forEach(name => expect(element.classList).not.toContain(name))
    })

    test.each(Object.keys(SIZE_LOOK))('the %s size adds its classes, never narrower than tall, even with one letter', async (size) => {
      const { element } = await mount(ButtonController, { size, slots: { default: 'A' } })
      const [height, minWidth] = SIZE_LOOK[size]

      expect(element.dataset.size).toBe(size)
      expect([...element.classList]).toEqual(expect.arrayContaining(SIZE_LOOK[size]))
      expect(minWidth.replace('min-w-', 'h-')).toBe(height)
    })

    test.each([
      ['invisible', { variant: 'invisible' }, 'variant', 'invisible'],
      ['inactive', { inactive: true }, 'inactive', 'true']
    ])('an %s button carries the attribute its shadow classes exclude', async (_, args, name, value) => {
      const { element } = await mount(ButtonController, { ...LABEL, ...args })

      expect(element.dataset[name]).toBe(value)
    })

    test('block fills its container', async () => {
      const { element } = await mount(ButtonController, { ...LABEL, block: true })

      expect(element.dataset.block).toBe('true')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:data-[block=true]:flex', 'tw:w-full']))
    })

    test('aligned to the start, its content starts at the left', async () => {
      const { element } = await mount(ButtonController, { ...LABEL, alignContent: 'start' })

      expect(element.dataset.alignContent).toBe('start')
      expect(element.classList).toContain('tw:justify-start')
      expect(element.classList).not.toContain('tw:justify-center')
    })

    test('a caller can switch off a class', async () => {
      const { element } = await mount(ButtonController, { ...LABEL, classes: { 'tw:not-data-[variant=invisible]:not-data-[inactive=true]:shadow-hard': false } })

      expect(element.classList).not.toContain('tw:not-data-[variant=invisible]:not-data-[inactive=true]:shadow-hard')
      expect(element.classList).toContain('tw:h-9.5')
    })

    test('places the leading visual before the label and the trailing one after it, both hidden from screen readers', async () => {
      const { element } = await mount(ButtonController, {
        slots: { default: 'Open', leadingVisual: { values: { name: 'download' } }, trailingVisual: { values: { name: 'external' } } }
      })
      const [leading, label, trailing] = element.children

      expect(leading.getAttribute('data-yo-common--icon-name-value')).toBe('download')
      expect(label.textContent).toBe('Open')
      expect(trailing.getAttribute('data-yo-common--icon-name-value')).toBe('external')
      expect(iconsOf(element).map(icon => icon.getAttribute('aria-hidden'))).toEqual(['true', 'true'])
    })

    // built in the test: components render only once registered
    test.each([
      ['text', () => 'download'],
      ['another component', () => Common.Counter.render({ values: { count: 2 } })],
      ['raw SVG', () => html`<svg viewBox="0 0 16 16"></svg>`],
      ['an icon name outside the set', () => ({ values: { name: 'rocket' } })]
    ])('refuses %s as a visual', (_, visualFor) => {
      const visual = visualFor()
      expect(() => ButtonController.render({ slots: { default: 'Download', leadingVisual: visual } })).toThrow(ArgumentError)
      expect(() => ButtonController.render({ slots: { default: 'Download', trailingVisual: visual } })).toThrow(ArgumentError)
    })

    test('refuses a missing label', () => {
      const error = errorFrom(() => ButtonController.render())

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--button')
    })

    test('tag a with an href renders a link with no type', async () => {
      const { element } = await mount(ButtonController, { tag: 'a', attributes: { href: 'https://example.com/paper.pdf' }, ...LABEL })

      expect(element.localName).toBe('a')
      expect(element.getAttribute('href')).toBe('https://example.com/paper.pdf')
      expect(element.hasAttribute('type')).toBe(false)
    })

    test.each([
      ['without an href', { tag: 'a' }],
      ['inactive', { tag: 'a', attributes: { href: 'https://example.com' }, inactive: true }],
      ['loading', { tag: 'a', attributes: { href: 'https://example.com' }, loading: true }],
      ['inactive and loading', { inactive: true, loading: true }],
      ['as a div', { tag: 'div' }]
    ])('refuses to render %s', (_, args) => {
      const error = errorFrom(() => ButtonController.render({ ...LABEL, ...args }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--button')
    })

    test('has an empty live region at rest, for the loading announcement', async () => {
      const { element } = await mount(ButtonController, { ...LABEL, values: { loadingAnnouncement: 'Sending to your reMarkable' } })

      expect(liveRegionOf(element).getAttribute('aria-live')).toBe('polite')
      expect(liveRegionOf(element).textContent).toBe('')
    })

    test('inactive, writes its look and aria-disabled, never disabled, and stays focusable', async () => {
      const { element } = await mount(ButtonController, { ...LABEL, inactive: true })
      element.focus()

      expect([...element.classList]).toEqual(expect.arrayContaining(INACTIVE_LOOK))
      expect(element.getAttribute('aria-disabled')).toBe('true')
      expect(element.hasAttribute('disabled')).toBe(false)
      expect(document.activeElement).toBe(element)
    })

    test('loading, shows the spinner instead of the leading visual, keeps the label and announces the words', async () => {
      const { element } = await mount(ButtonController, {
        loading: true,
        values: { loadingAnnouncement: 'Sending to your reMarkable' },
        slots: { default: 'Download', leadingVisual: { values: { name: 'download' } } }
      })

      expect(element.firstElementChild.dataset.controller).toBe('yo-common--spinner')
      expect(iconsOf(element)).toEqual([])
      expect(labelOf(element).textContent).toBe('Download')
      expect(liveRegionOf(element).textContent).toBe('Sending to your reMarkable')
      expect(element.getAttribute('aria-disabled')).toBe('true')
      expect(element.classList).toContain('tw:data-[loading=true]:cursor-progress')
    })

    test('with a count of 0, shows no counter', async () => {
      const { element } = await mount(ButtonController, { ...LABEL, values: { count: 0 } })

      expect(counterOf(element)).toBeNull()
    })

    test.each([
      ['default', 'default'],
      ['danger', 'default'],
      ['invisible', 'default'],
      ['primary', 'inverse']
    ])('with a count, a %s button shows a %s counter after the label', async (variant, counterVariant) => {
      const { element } = await mount(ButtonController, { ...LABEL, variant, values: { count: 3 } })

      expect(counterOf(element).dataset.variant).toBe(counterVariant)
      expect(counterOf(element).dataset.size).toBe('medium')
      expect(counterOf(element).textContent).toBe('3')
      expect(counterOf(element).previousElementSibling).toBe(labelOf(element))
    })

    test('a count above 99 shows 99+', async () => {
      const { element } = await mount(ButtonController, { ...LABEL, values: { count: 120 } })

      expect(counterOf(element).textContent).toBe('99+')
    })

    test('with a trailing action, draws a chevron-down after the label and the count', async () => {
      const { element } = await mount(ButtonController, { ...LABEL, trailingAction: true, values: { count: 3 } })

      expect(element.dataset.trailingAction).toBe('true')
      expect(actionOf(element).previousElementSibling).toBe(counterOf(element))
      expect([...actionOf(element).classList]).toEqual(expect.arrayContaining(['tw:border-l', 'tw:border-current']))
      expect(actionOf(element).classList).not.toContain('tw:ml-auto')
    })

    test('aligned to the start, the trailing action moves to the far end', async () => {
      const { element } = await mount(ButtonController, { ...LABEL, trailingAction: true, alignContent: 'start', block: true })

      expect(actionOf(element).classList).toContain('tw:ml-auto')
    })

    test('without a trailing action, draws no chevron', async () => {
      const { element } = await mount(ButtonController, LABEL)

      expect(actionOf(element)).toBeUndefined()
    })

    test('passes the caller\'s ARIA for a menu it opens', async () => {
      const { element } = await mount(ButtonController, { ...LABEL, trailingAction: true, aria: { haspopup: 'menu', expanded: false } })

      expect(element.getAttribute('aria-haspopup')).toBe('menu')
      expect(element.getAttribute('aria-expanded')).toBe('false')
    })

    test('without a tooltip, has no aria-describedby', async () => {
      const { element } = await mount(ButtonController, LABEL)

      expect(element.hasAttribute('aria-describedby')).toBe(false)
    })

    test('with a tooltip, places it inside and is described by its bubble, from the caller\'s id', async () => {
      const { element } = await mount(ButtonController, { id: 'raise-limit', slots: { default: 'Raise the limit', tooltip: 'Up to 100 MB' } })
      const bubble = element.querySelector('[role="tooltip"]')
      const tooltip = element.querySelector('[data-controller="yo-common--tooltip"]')

      expect(tooltip.id).toBe('raise-limit-tooltip')
      expect(tooltip.classList).toContain('tw:cursor-default')
      expect(bubble.id).toBe('raise-limit-tooltip-bubble')
      expect(bubble.textContent).toBe('Up to 100 MB')
      expect(element.getAttribute('aria-describedby')).toBe('raise-limit-tooltip-bubble')
    })

    test('with a tooltip and no id, points at its bubble from the generated id, also after a re-render', async () => {
      const { element, view } = await mountDownloads({ tooltip: 'Up to 100 MB' })
      const bubbleId = () => element.querySelector('[role="tooltip"]').id

      expect(element.id).toMatch(/^yo-common--button-\d+$/)
      expect(element.getAttribute('aria-describedby')).toBe(`${element.id}-tooltip-bubble`)
      expect(bubbleId()).toBe(`${element.id}-tooltip-bubble`)

      view.tooltipValue = 'Up to 200 MB'
      await nextTick()

      expect(element.querySelector('[role="tooltip"]').textContent).toBe('Up to 200 MB')
      expect(element.getAttribute('aria-describedby')).toBe(`${element.id}-tooltip-bubble`)
      expect(bubbleId()).toBe(`${element.id}-tooltip-bubble`)
    })
  })

  describe('#press', () => {
    test('reaches the caller\'s method', async () => {
      const { element } = await mountDownloads()

      element.click()

      expect(pressed).toEqual(['start'])
    })

    // A pointer click lands on what is under it: the label or the icon, not the button itself.
    test.each([
      ['its label', labelOf],
      ['its icon', element => iconsOf(element)[0]]
    ])('a click on %s reaches the caller\'s method', async (_, partOf) => {
      const { element } = await mountDownloads()

      partOf(element).dispatchEvent(new window.MouseEvent('click', { bubbles: true }))

      expect(pressed).toEqual(['start'])
    })

    test.each([
      ['inactive', { inactive: true }],
      ['loading', { loading: true }]
    ])('%s, never reaches the caller\'s method', async (_, values) => {
      const { element } = await mountDownloads(values)

      element.click()

      expect(pressed).toEqual([])
    })

    test('a click on its tooltip never reaches the caller\'s method', async () => {
      const { element } = await mountDownloads({ tooltip: 'Up to 100 MB' })

      element.querySelector('[role="tooltip"]').click()

      expect(pressed).toEqual([])
    })
  })

  describe('#loadingValue', () => {
    test('when the caller starts loading, the live region already there gets the announcement', async () => {
      const { element, view } = await mountDownloads()
      const liveRegion = liveRegionOf(element)

      view.loadingValue = true
      await nextTick()

      expect(liveRegionOf(element)).toBe(liveRegion)
      expect(liveRegion.textContent).toBe('Sending to your reMarkable')
      expect(element.firstElementChild.dataset.controller).toBe('yo-common--spinner')
    })
  })

  describe('#inactiveValue', () => {
    test('set together with loading, is reported, and the last good render stays', async () => {
      const { element, component } = await mount(ButtonController, { ...LABEL, loading: true })
      const reported = []
      component.application.handleError = (error) => reported.push(error)

      component.inactiveValue = true
      await nextTick()

      expect(reported).toEqual([expect.any(ArgumentError)])
      expect(element.classList).not.toContain('tw:data-[inactive=true]:bg-page')
      expect(element.firstElementChild.dataset.controller).toBe('yo-common--spinner')
    })
  })
})
