/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { NavRailComponent } from '../../../../src/app/components/layout/nav_rail_component.js'
import { BaseComponent, html } from '../../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import { restorePopoverMethods, stubPopoverMethods } from '../../../support/popover.js'
import * as Components from '../../../../src/app/components/index.js'

const SECTIONS = [
  ['New download', 'plus'],
  ['Downloads', 'list'],
  ['Documents', 'file'],
  ['Notices', 'bell'],
  ['Configurations', 'sliders']
]
const RAIL = {
  id: 'rail',
  values: { label: 'YoLeo', profileLabel: 'Profile and preferences' },
  slots: {
    avatar: { values: { name: 'Alberto Hernandez' } },
    items: SECTIONS.map(([label, icon]) => ({ values: { label, icon }, attributes: { href: `#${icon}` } })),
    cloudStatus: { values: { label: 'reMarkable cloud: connected' } }
  }
}

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const withoutSlot = name => ({ ...RAIL, slots: Object.fromEntries(Object.entries(RAIL.slots).filter(([slot]) => slot !== name)) })
const profileButtonOf = element => element.querySelector('button')
// the elements aria-labelledby points at, in order
const labelsOf = element => element.getAttribute('aria-labelledby').split(' ').map(id => document.getElementById(id))
const componentsOf = (element, name) => [...element.querySelectorAll(`[data-controller="yo-${name}"]`)]

// A view that opens the profile when the avatar is pressed.
const opened = []
class Popup extends BaseComponent {
  static {
    this.identifier = 'yo-test--popup'
  }

  static template () {
    return html`${NavRailComponent.render({ ...RAIL, actions: { openProfile: this.boundMethodToChildComponent('openProfile') } })}`
  }

  openProfile () {
    opened.push('profile')
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountPopup = async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(Popup.identifier, Popup)
  render(Popup.render(), container)
  await application.start()
  return container.querySelector('nav')
}

beforeEach(stubPopoverMethods)
afterEach(restorePopoverMethods)
afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  opened.length = 0
})

describe('NavRail', () => {
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('renders a nav named by its label', async () => {
      const { element } = await mount(NavRailComponent, RAIL)

      expect(element.localName).toBe('nav')
      expect(element.getAttribute('aria-label')).toBe('YoLeo')
    })

    test('places the profile button, the items in order, and the cloud status last', async () => {
      const { element } = await mount(NavRailComponent, RAIL)
      const items = componentsOf(element, 'layout--nav-rail-item')
      const cloudStatus = element.querySelector('[data-controller="yo-layout--cloud-status-indicator"]')

      expect(element.firstElementChild.contains(profileButtonOf(element))).toBe(true)
      expect(items.map(item => item.getAttribute('href'))).toEqual(SECTIONS.map(([, icon]) => `#${icon}`))
      expect(element.lastElementChild).toBe(cloudStatus)
      expect(cloudStatus.dataset.placement).toBe('rail')
      expect(cloudStatus.classList).toContain('tw:mt-auto')
    })

    test('the profile button holds the 36px avatar and is named by profileLabel, shown in its tooltip, then the initials', async () => {
      const { element } = await mount(NavRailComponent, RAIL)
      const button = profileButtonOf(element)
      const avatar = componentsOf(button, 'ui--avatar')[0]
      const [bubble, initials] = labelsOf(button)

      expect(button.getAttribute('type')).toBe('button')
      expect(button.hasAttribute('aria-describedby')).toBe(false)
      expect([...button.classList]).toEqual(expect.arrayContaining(['tw:w-full', 'tw:h-14']))
      expect(button.classList).not.toContain('tw:h-9.5')
      expect(avatar.classList).toContain('tw:size-9')
      expect(avatar.classList).not.toContain('tw:size-8')
      expect(bubble.getAttribute('role')).toBe('tooltip')
      expect(bubble.textContent.trim()).toBe('Profile and preferences')
      expect(avatar.contains(initials)).toBe(true)
      expect(initials.textContent).toBe('AH')
    })

    test('without a label, raises an ArgumentError', () => {
      const error = errorFrom(() => NavRailComponent.render({ ...RAIL, values: { profileLabel: 'Profile and preferences' } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-layout--nav-rail')
    })

    test('without a profileLabel, raises an ArgumentError', () => {
      const error = errorFrom(() => NavRailComponent.render({ ...RAIL, values: { label: 'YoLeo' } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-layout--nav-rail')
    })

    test.each(['avatar', 'items', 'cloudStatus'])('without the %s slot, raises an ArgumentError', (slot) => {
      const error = errorFrom(() => NavRailComponent.render(withoutSlot(slot)))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-layout--nav-rail')
    })
  })

  describe('#requestOpenProfile', () => {
    test('pressing the avatar\'s button runs the caller\'s openProfile once', async () => {
      const element = await mountPopup()

      profileButtonOf(element).click()

      expect(opened).toEqual(['profile'])
    })

    test('a click on an item or on the rail never reaches the caller\'s method', async () => {
      const element = await mountPopup()

      componentsOf(element, 'layout--nav-rail-item')[1].click()
      element.click()

      expect(opened).toEqual([])
    })

    test('a click on the profile tooltip never reaches the caller\'s method', async () => {
      const element = await mountPopup()

      labelsOf(profileButtonOf(element))[0].click()

      expect(opened).toEqual([])
    })
  })
})
