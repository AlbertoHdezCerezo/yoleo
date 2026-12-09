/**
 * @jest-environment jsdom
 */
import { jest } from '@jest/globals'
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { deserialize, serialize } from 'node:v8'
import { provideContext } from '../../../src/app/context/provided_context.js'
import { MockApplicationContext } from '../../../src/app/context/mock/mock_application_context.js'
import { CloudStatusChanged } from '../../../src/app/events/cloud/cloud_status_changed.js'
import { ConnectivityCheckManager } from '../../../src/app/managers/cloud/connectivity_check_manager.js'
import { OpenManagerManager } from '../../../src/app/managers/pages/open_manager_manager.js'
import { SECTIONS } from '../../../src/app/pages/section_address.js'
import { ShowManager } from '../../../src/app/managers/profile/show_manager.js'
import AppLayout from '../../../src/components/layout/app_layout_controller.js'
import Section from '../../../src/components/layout/section_controller.js'
import { BaseApi } from '../../../src/lib/remarkable_cloud/base_api/base_api.js'
import { BaseComponent, html, StimulusValueTypes } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { restorePopoverMethods, stubPopoverMethods } from '../../support/popover.js'
import * as Components from '../../../src/components/index.js'

// jsdom has no structuredClone, which the mock context copies a broadcast with
globalThis.structuredClone ??= value => deserialize(serialize(value))

const VERSION = '1.0.0'

/** A section as the section file lists them: it draws a Section, and keeps what the layout gave it. */
class SampleSection extends BaseComponent {
  static {
    this.identifier = 'yo-test--sample-section'
    this.variants('surface', { popup: '', sidePanel: '', manager: '' }, { default: 'popup' })
    this.value('cloudState', StimulusValueTypes.String, { default: 'connected' })
    this.value('currentItemId', StimulusValueTypes.String, { default: '' })
    this.actions({ navigate: 'yo-test--sample-section:navigate' })
  }

  static template () {
    return Section.render({ surface: this.surface, slots: { header: { slots: { title: 'Sample' } }, default: html`<p>Sample content</p>` } })
  }

  navigate () {}
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const mounted = []

/** Lets Stimulus report value changes, the window its address change, and the managers resolve. */
const settle = () => new Promise(resolve => setTimeout(resolve, 0))

const mountLayout = async ({ surface = 'popup', section, currentItemId, sections = {}, context = new MockApplicationContext({ sender: surface, replyDelayMs: 0 }) } = {}) => {
  const container = document.createElement('div')
  document.body.append(container)
  provideContext(container, context)
  const application = new Application(container)
  // what the layout hands to Stimulus's error handler, kept rather than logged
  const errors = []
  application.handleError = (error) => errors.push(error)
  mounted.push({ application, container })
  register(application, Components)
  application.register(SampleSection.identifier, SampleSection)
  render(AppLayout.render({ surface, values: { section, currentItemId, version: VERSION }, props: { sections } }), container)
  await application.start()
  await settle()
  const element = container.firstElementChild
  return {
    element,
    context,
    errors,
    layout: application.getControllerForElementAndIdentifier(element, AppLayout.identifier),
    section: () => application.getControllerForElementAndIdentifier(element.querySelector(`[data-controller="${SampleSection.identifier}"]`), SampleSection.identifier)
  }
}

const indicatorOf = element => element.querySelector('[data-controller="yo-layout--cloud-status-indicator"]')
const stateOf = element => indicatorOf(element).getAttribute('data-yo-layout--cloud-status-indicator-state-value')
const titleOf = element => element.querySelector('main h1').textContent.trim()
const currentLinkOf = element => element.querySelector('[aria-current="page"]')

let checkConnectivity
let showProfile
let openManager

beforeEach(() => {
  stubPopoverMethods()
  checkConnectivity = jest.spyOn(ConnectivityCheckManager, 'call').mockResolvedValue('connected')
  showProfile = jest.spyOn(ShowManager, 'call').mockResolvedValue({ id: 'account-fixture' })
  openManager = jest.spyOn(OpenManagerManager, 'call').mockResolvedValue()
  jest.spyOn(window, 'close').mockImplementation(() => {})
})

afterEach(() => {
  mounted.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  window.history.replaceState(null, '', '/')
  document.title = ''
  jest.restoreAllMocks()
  restorePopoverMethods()
})

describe('AppLayout', () => {
  beforeAll(() => {
    register(new Application(), Components)
  })

  describe('.render', () => {
    test('without a version, raises an ArgumentError', () => {
      expect(() => AppLayout.render({ props: { sections: {} } })).toThrow(ArgumentError)
    })

    test('a section without a component renders the frame with a Section titled with the section, with nothing in it', async () => {
      const { element } = await mountLayout({ surface: 'sidePanel', section: 'downloads' })
      const frame = element.querySelector('[data-controller="yo-layout--panel-frame"]')
      const section = element.querySelector('main [data-controller="yo-layout--section"]')

      expect(frame.dataset.surface).toBe('sidePanel')
      expect(section.dataset.surface).toBe('sidePanel')
      expect(titleOf(element)).toBe('Downloads')
      expect(section.lastElementChild.childElementCount).toBe(0)
      expect(element.querySelector('footer').textContent).toContain(VERSION)
      expect(element.querySelector('footer').textContent).toContain('Not an official reMarkable product')
    })

    test('the popup and the side panel get the rail, with the five sections linked and the current one marked', async () => {
      const { element } = await mountLayout({ surface: 'popup', section: 'notices' })
      const items = [...element.querySelectorAll('[data-controller="yo-layout--nav-rail-item"]')]

      expect(items.map(item => item.getAttribute('href'))).toEqual(['#new-download', '#downloads', '#documents', '#notices', '#configurations'])
      expect(currentLinkOf(element).getAttribute('href')).toBe('#notices')
    })

    test('the Manager gets the top bar, as tabs, and its page', async () => {
      const { element } = await mountLayout({ surface: 'manager', section: 'configurations' })

      expect(element.querySelector('[data-controller="yo-layout--top-bar"]')).not.toBeNull()
      expect(element.querySelector('[data-controller="yo-layout--manager-page"]')).not.toBeNull()
      expect(element.querySelector('main [data-controller="yo-layout--section"]').dataset.surface).toBe('manager')
      expect(currentLinkOf(element).getAttribute('href')).toBe('#configurations')
    })

    test('the Manager titles the sections only it shows, with no tab current', async () => {
      const { element } = await mountLayout({ surface: 'manager', section: 'profile' })

      expect(titleOf(element)).toBe('Profile and preferences')
      expect(currentLinkOf(element)).toBeNull()
    })

    test.each(['popup', 'sidePanel', 'manager'])('the section\'s component in the %s gets the surface, the cloud\'s state and the item, inside the frame\'s main', async (surface) => {
      const { element, section } = await mountLayout({ surface, section: 'documents', currentItemId: 'd12', sections: { documents: SampleSection } })

      expect(section().surfaceValue).toBe(surface)
      expect(section().cloudStateValue).toBe('connected')
      expect(section().currentItemIdValue).toBe('d12')
      expect(element.querySelector(`main [data-controller="${SampleSection.identifier}"]`)).not.toBeNull()
    })

    test('the section\'s navigate is the layout\'s', async () => {
      const { element, section } = await mountLayout({ surface: 'manager', section: 'documents', sections: { documents: SampleSection } })

      section().dispatch('navigate', { detail: { section: 'downloads' } })
      await settle()

      expect(window.location.hash).toBe('#downloads')
      expect(titleOf(element)).toBe('Downloads')
    })
  })

  describe('#connect', () => {
    test('shows checking at once, then the state the cloud check gives', async () => {
      let answer
      checkConnectivity.mockReturnValue(new Promise(resolve => { answer = resolve }))
      const { element } = await mountLayout()

      expect(stateOf(element)).toBe('checking')
      expect(indicatorOf(element).querySelector('button').getAttribute('aria-labelledby')).toBeTruthy()

      answer('noAccess')
      await settle()

      expect(stateOf(element)).toBe('noAccess')
    })

    test('a check the cloud fails shows not connected', async () => {
      checkConnectivity.mockRejectedValue(new BaseApi.ProtocolError('The cloud answered in a way YoLeo cannot read'))
      const { element } = await mountLayout()

      expect(stateOf(element)).toBe('notConnected')
    })

    test('a check that fails for another reason shows not connected too, and reports the error', async () => {
      checkConnectivity.mockRejectedValue(new TypeError('a bug'))
      const { element, errors } = await mountLayout()

      expect(stateOf(element)).toBe('notConnected')
      expect(errors).toEqual([expect.any(TypeError)])
    })

    test('follows CloudStatusChanged', async () => {
      const { element, context } = await mountLayout()

      context.publish(new CloudStatusChanged({ state: 'noAccess' }, { sender: 'manager' }))
      await settle()

      expect(stateOf(element)).toBe('noAccess')
    })

    test('with no account, the Manager opens on the set-up wizard, in place of the address it was at', async () => {
      showProfile.mockResolvedValue(null)
      window.history.replaceState(null, '', '#downloads')
      const steps = window.history.length
      const { element } = await mountLayout({ surface: 'manager', section: 'downloads' })

      expect(titleOf(element)).toBe('Set up')
      expect(window.location.hash).toBe('#pairing')
      expect(window.history.length).toBe(steps)
    })

    test('with no account, the popup keeps its section', async () => {
      showProfile.mockResolvedValue(null)
      const { element } = await mountLayout({ surface: 'popup', section: 'downloads' })

      expect(titleOf(element)).toBe('Downloads')
    })

    test('with an account, the Manager keeps its section', async () => {
      const { element } = await mountLayout({ surface: 'manager', section: 'downloads' })

      expect(titleOf(element)).toBe('Downloads')
    })

    test('in the Manager, the tab\'s title names the section, and follows it', async () => {
      await mountLayout({ surface: 'manager', section: 'notices' })
      expect(document.title).toBe('Notices · YoLeo')

      window.location.hash = '#documents'
      await settle()
      expect(document.title).toBe('Documents · YoLeo')
    })
  })

  describe('#disconnect', () => {
    test('stops following CloudStatusChanged', async () => {
      const { element, layout, context } = await mountLayout()
      element.remove()
      await settle()

      context.publish(new CloudStatusChanged({ state: 'noAccess' }, { sender: 'manager' }))

      expect(layout.cloudStateValue).toBe('connected')
    })
  })

  describe('#checkConnection', () => {
    test('pressing the cloud status checks again, through checking', async () => {
      const { element } = await mountLayout()
      let answer
      checkConnectivity.mockReturnValue(new Promise(resolve => { answer = resolve }))

      indicatorOf(element).querySelector('button').click()
      await settle()

      expect(stateOf(element)).toBe('checking')
      answer('notConnected')
      await settle()
      expect(stateOf(element)).toBe('notConnected')
      expect(checkConnectivity).toHaveBeenCalledTimes(2)
    })
  })

  describe('#showAddressedSection', () => {
    test('a new address switches the section, its item and the current link', async () => {
      const { element, section } = await mountLayout({ surface: 'sidePanel', sections: { documents: SampleSection } })

      window.location.hash = '#documents/d12'
      await settle()

      expect(section().currentItemIdValue).toBe('d12')
      expect(currentLinkOf(element).getAttribute('href')).toBe('#documents')
    })

    test('an empty address goes back to New download', async () => {
      const { element } = await mountLayout({ surface: 'manager', section: 'documents' })

      window.location.hash = '#'
      await settle()

      expect(titleOf(element)).toBe('New download')
    })

    test.each([['#elsewhere', 'popup'], ['#profile', 'popup'], ['#pairing', 'sidePanel']])('%s is ignored in the %s', async (hash, surface) => {
      const { element } = await mountLayout({ surface, section: 'notices' })

      window.location.hash = hash
      await settle()

      expect(titleOf(element)).toBe('Notices')
    })

    test.each(['popup', 'sidePanel', 'manager'])('in the %s, the frame stays: only the section inside it changes', async (surface) => {
      const { element } = await mountLayout({ surface, section: 'documents', sections: { documents: SampleSection } })
      const navigation = element.querySelector('nav')
      const main = element.querySelector('main')

      window.location.hash = '#notices'
      await settle()

      expect(element.querySelector('nav')).toBe(navigation)
      expect(element.querySelector('main')).toBe(main)
      expect(titleOf(element)).toBe('Notices')
    })

    test('switching from the rail leaves the focus on the link pressed', async () => {
      const { element } = await mountLayout({ surface: 'popup', section: 'documents', sections: { documents: SampleSection } })
      const pressed = element.querySelector('nav a[href="#notices"]')
      pressed.focus()

      // what following the link does: jsdom follows no link
      window.location.hash = '#notices'
      await settle()

      expect(document.activeElement).toBe(pressed)
    })
  })

  describe('#navigate', () => {
    test('visits the section and the item, and moves the focus to the new section\'s title', async () => {
      const { element, section } = await mountLayout({ surface: 'popup', section: 'notices', sections: { notices: SampleSection, documents: SampleSection } })

      section().dispatch('navigate', { detail: { section: 'documents', currentItemId: 'd12' } })
      await settle()

      expect(window.location.hash).toBe('#documents/d12')
      expect(document.activeElement).toBe(element.querySelector('main h1'))
    })

    test.each([['popup', 'profile'], ['popup', 'pairing'], ['sidePanel', 'pairing']])('in the %s, %s opens the Manager there', async (surface, managerSection) => {
      const { section } = await mountLayout({ surface, section: 'notices', sections: { notices: SampleSection } })

      section().dispatch('navigate', { detail: { section: managerSection } })
      await settle()

      expect(openManager).toHaveBeenCalledWith({ section: managerSection, currentItemId: '' })
      expect(window.location.hash).toBe('')
    })

    test('the popup closes once the Manager is open; the side panel stays', async () => {
      const popup = await mountLayout({ surface: 'popup', section: 'notices', sections: { notices: SampleSection } })
      popup.section().dispatch('navigate', { detail: { section: 'pairing' } })
      await settle()
      expect(window.close).toHaveBeenCalledTimes(1)

      const sidePanel = await mountLayout({ surface: 'sidePanel', section: 'notices', sections: { notices: SampleSection } })
      sidePanel.section().dispatch('navigate', { detail: { section: 'pairing' } })
      await settle()
      expect(window.close).toHaveBeenCalledTimes(1)
    })

    test('in the Manager, pairing is one of its sections', async () => {
      const { element, section } = await mountLayout({ surface: 'manager', section: 'notices', sections: { notices: SampleSection } })

      section().dispatch('navigate', { detail: { section: 'pairing' } })
      await settle()

      expect(openManager).not.toHaveBeenCalled()
      expect(titleOf(element)).toBe('Set up')
    })

    test.each([
      ['to the section already shown', 'new-download'],
      ['to a section this page does not show', 'elsewhere']
    ])('a navigate %s leaves the next switch from the rail its focus', async (_, target) => {
      const { element, section } = await mountLayout({ surface: 'sidePanel', sections: { 'new-download': SampleSection } })
      section().dispatch('navigate', { detail: { section: target } })
      await settle()
      const notices = element.querySelector('nav a[href="#notices"]')
      notices.focus()

      window.location.hash = '#notices'
      await settle()

      expect(titleOf(element)).toBe('Notices')
      expect(document.activeElement).toBe(notices)
    })
  })

  describe('#openProfile', () => {
    test('the Manager shows the profile, and the focus stays on the avatar', async () => {
      const { element } = await mountLayout({ surface: 'manager', section: 'notices' })
      const avatarButton = element.querySelector('nav button[aria-labelledby*="-profile-tooltip-bubble"]')
      avatarButton.focus()

      avatarButton.click()
      await settle()

      expect(titleOf(element)).toBe('Profile and preferences')
      expect(document.activeElement).toBe(avatarButton)
    })

    test('the popup opens the Manager on the profile', async () => {
      const { element } = await mountLayout({ surface: 'popup', section: 'notices' })

      element.querySelector('nav button[aria-labelledby*="-profile-tooltip-bubble"]').click()
      await settle()

      expect(openManager).toHaveBeenCalledWith({ section: 'profile', currentItemId: '' })
    })
  })

  describe('.titleOf', () => {
    test('names every section', () => {
      SECTIONS.forEach(section => expect(AppLayout.titleOf(section)).toEqual(expect.stringMatching(/\S/)))
    })
  })
})
