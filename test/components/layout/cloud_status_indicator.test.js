/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import * as Layout from '../../../src/components/layout/index.js'
import { CloudStatusIndicatorController } from '../../../src/components/layout/cloud_status_indicator_controller.js'
import { BaseComponent, html, StimulusValueTypes } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import { restorePopoverMethods, stubPopoverMethods } from '../../support/popover.js'
import * as Components from '../../../src/components/index.js'

const CONNECTED = { values: { label: 'reMarkable cloud: connected' } }

// the states with a dot: its colour and its shape
const DOTS = {
  connected: ['tw:not-forced-colors:text-success', 'M0 0H10V10H0Z'],
  notConnected: ['tw:not-forced-colors:text-attention', 'M5 0L10 10H0Z'],
  noAccess: ['tw:not-forced-colors:text-danger', 'M0 1.5V10H8.5Z M1.5 0H10V8.5Z']
}

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const buttonOf = element => element.querySelector('button')
const iconOf = element => element.querySelector('[data-controller="yo-common--icon"]')
const dotOf = element => element.querySelector('svg:not([data-controller])')
const spinnerOf = element => element.querySelector('[data-controller="yo-common--spinner"]')
const tooltipOf = element => element.querySelector('[data-controller="yo-common--tooltip"]')
const bubbleOf = element => element.querySelector('[role="tooltip"]')

// A view's rail, which checks the connection again when the indicator is pressed.
const checks = []
class Rail extends BaseComponent {
  static {
    this.identifier = 'yo-test--rail'
    this.value('state', StimulusValueTypes.String, { default: 'connected' })
  }

  static template () {
    return html`${CloudStatusIndicatorController.render({
      values: { ...CONNECTED.values, state: this.state },
      actions: { check: this.boundMethodToChildComponent('checkConnection') }
    })}`
  }

  checkConnection () {
    checks.push('check')
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const rails = []
const mountRail = async (values = {}) => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  rails.push({ application, container })
  register(application, Components)
  application.register(Rail.identifier, Rail)
  render(Rail.render({ values }), container)
  await application.start()
  return container.querySelector('[data-controller="yo-layout--cloud-status-indicator"]')
}

beforeEach(stubPopoverMethods)
afterEach(restorePopoverMethods)
afterEach(() => {
  rails.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  checks.length = 0
})

describe('CloudStatusIndicator', () => {
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('renders an invisible Button filling it, with the muted tablet icon, connected and in the rail by default', async () => {
      const { element } = await mount(CloudStatusIndicatorController, CONNECTED)
      const button = buttonOf(element)

      expect(button.dataset.controller).toBe('yo-common--button')
      expect(button.getAttribute('type')).toBe('button')
      expect(button.dataset.variant).toBe('invisible')
      expect([...button.classList]).toEqual(expect.arrayContaining(['tw:size-full', 'tw:group']))
      expect(button.classList).not.toContain('tw:h-9.5')
      expect(element.dataset.placement).toBe('rail')
      expect(dotOf(element).classList).toContain(DOTS.connected[0])
      expect(iconOf(element).getAttribute('data-yo-common--icon-name-value')).toBe('tablet')
      expect(iconOf(element).classList).toContain('tw:not-forced-colors:text-ink-muted')
      expect(iconOf(element).getAttribute('aria-hidden')).toBe('true')
    })

    test.each(Object.entries(DOTS))('%s, writes its state and draws its dot, hidden from screen readers', async (state, [colour, shape]) => {
      const { element } = await mount(CloudStatusIndicatorController, { values: { ...CONNECTED.values, state } })

      expect(element.getAttribute('data-yo-layout--cloud-status-indicator-state-value')).toBe(state)
      expect(dotOf(element).classList).toContain(colour)
      expect(dotOf(element).querySelector('path').getAttribute('d')).toBe(shape)
      expect(dotOf(element).getAttribute('aria-hidden')).toBe('true')
    })

    test('in forced colours, draws the dot in the system text colour', async () => {
      const { element } = await mount(CloudStatusIndicatorController, CONNECTED)

      expect([...dotOf(element).classList]).toEqual(expect.arrayContaining(['tw:forced-colors:forced-color-adjust-none', 'tw:forced-colors:text-[CanvasText]']))
    })

    test('checking, writes its state and keeps the tablet icon, with a small spinner, hidden from screen readers, in place of the dot', async () => {
      const { element } = await mount(CloudStatusIndicatorController, { values: { ...CONNECTED.values, state: 'checking' } })

      expect(element.getAttribute('data-yo-layout--cloud-status-indicator-state-value')).toBe('checking')
      expect(iconOf(element).getAttribute('data-yo-common--icon-name-value')).toBe('tablet')
      expect(spinnerOf(element).dataset.size).toBe('small')
      expect([...spinnerOf(element).classList]).toEqual(expect.arrayContaining(['tw:absolute', 'tw:-top-1', 'tw:-right-1.5']))
      expect(spinnerOf(element).getAttribute('aria-hidden')).toBe('true')
      expect(dotOf(element)).toBeNull()
    })

    test('checking, in forced colours, draws the spinner\'s halo in the background colour', async () => {
      const { element } = await mount(CloudStatusIndicatorController, { values: { ...CONNECTED.values, state: 'checking' } })

      expect(spinnerOf(element).classList).toContain('tw:forced-colors:outline-[Canvas]')
    })

    test('its button is named by a label tooltip inside it, whose bubble shows the label', async () => {
      const { element } = await mount(CloudStatusIndicatorController, { ...CONNECTED, id: 'cloud-status' })
      const button = buttonOf(element)

      expect(tooltipOf(element).getAttribute('data-yo-common--tooltip-type-value')).toBe('label')
      expect(bubbleOf(element).textContent.trim()).toBe('reMarkable cloud: connected')
      expect(button.getAttribute('aria-labelledby')).toBe(bubbleOf(element).id)
      expect(button.hasAttribute('aria-describedby')).toBe(false)
    })

    test.each([
      ['rail', ['tw:w-full', 'tw:h-14'], 'large', 'e'],
      ['topBar', ['tw:size-10'], 'medium', 's']
    ])('placement %s, sizes the indicator and its icon and opens the tooltip that way', async (placement, size, iconSize, direction) => {
      const { element } = await mount(CloudStatusIndicatorController, { ...CONNECTED, placement })

      expect(element.dataset.placement).toBe(placement)
      expect([...element.classList]).toEqual(expect.arrayContaining(size))
      expect(iconOf(element).dataset.size).toBe(iconSize)
      expect(tooltipOf(element).getAttribute('data-yo-common--tooltip-direction-value')).toBe(direction)
    })

    test('without a label, raises an ArgumentError', () => {
      const error = errorFrom(() => CloudStatusIndicatorController.render({}))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-layout--cloud-status-indicator')
    })

    test('with a state that is not one of the four, raises an ArgumentError', () => {
      expect(() => CloudStatusIndicatorController.render({ values: { ...CONNECTED.values, state: 'offline' } })).toThrow(ArgumentError)
    })

    test('is exported by the layout index', () => {
      expect(Layout.CloudStatusIndicator).toBe(CloudStatusIndicatorController)
    })
  })

  describe('#requestCheck', () => {
    test('runs the caller\'s method, also from a click on the icon', async () => {
      const element = await mountRail()

      buttonOf(element).click()
      iconOf(element).dispatchEvent(new window.MouseEvent('click', { bubbles: true }))

      expect(checks).toEqual(['check', 'check'])
    })

    test('while checking, a press never reaches the caller\'s method', async () => {
      const element = await mountRail({ state: 'checking' })

      buttonOf(element).click()

      expect(checks).toEqual([])
    })

    test('a click on its tooltip never reaches the caller\'s method', async () => {
      const element = await mountRail()

      bubbleOf(element).click()

      expect(checks).toEqual([])
    })
  })
})
