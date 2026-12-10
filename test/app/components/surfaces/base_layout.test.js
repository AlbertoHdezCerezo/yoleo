/**
 * @jest-environment jsdom
 */
import { jest } from '@jest/globals'
import { Application } from '@hotwired/stimulus'
import * as Components from '../../../../src/app/components/index.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { CloudStatusChanged } from '../../../../src/app/events/cloud/cloud_status_changed.js'
import { ConnectivityCheckManager } from '../../../../src/app/managers/cloud/connectivity_check_manager.js'
import { ShowManager } from '../../../../src/app/managers/profile/show_manager.js'
import { ManagerTab } from '../../../../src/lib/browser/manager_tab.js'
import { LayoutComponent as PopupLayout } from '../../../../src/app/components/surfaces/popup/layout_component.js'
import { LayoutComponent as SidePanelLayout } from '../../../../src/app/components/surfaces/side_panel/layout_component.js'
import { LayoutComponent as ManagerLayout } from '../../../../src/app/components/surfaces/manager/layout_component.js'
import { BaseApi } from '../../../../src/lib/remarkable_cloud/base_api/base_api.js'
import { DEFAULT_LANGUAGE, I18n } from '../../../../src/lib/i18n/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { restorePopoverMethods, stubPopoverMethods } from '../../../support/popover.js'
import { indicatorOf, mountLayout, settle, stateOf, titleOf, unmountLayouts, VERSION } from './mount_layout.js'

const SURFACES = [['popup', PopupLayout], ['sidePanel', SidePanelLayout], ['manager', ManagerLayout]]

/** The rail's items, or the top bar's tabs: the buttons that carry a section. */
const sectionButtonsOf = element => [...element.querySelectorAll('nav button[data-controller~="yo-layout--nav-rail-item"], nav button[data-controller~="yo-layout--top-bar-tab"]')]
const sectionButtonOf = (element, label) => sectionButtonsOf(element).find(button => button.textContent.includes(label))

let checkConnectivity
let openManager

beforeEach(() => {
  stubPopoverMethods()
  checkConnectivity = jest.spyOn(ConnectivityCheckManager, 'call').mockResolvedValue('connected')
  jest.spyOn(ShowManager, 'call').mockResolvedValue({ id: 'account-fixture' })
  openManager = jest.spyOn(ManagerTab, 'open').mockResolvedValue()
  jest.spyOn(window, 'close').mockImplementation(() => {})
})

afterEach(() => {
  unmountLayouts()
  I18n.use(DEFAULT_LANGUAGE)
  document.title = ''
  jest.restoreAllMocks()
  restorePopoverMethods()
})

describe('BaseLayout', () => {
  beforeAll(() => {
    register(new Application(), Components)
  })

  describe('.render', () => {
    test('without a version, raises an ArgumentError', () => {
      expect(() => PopupLayout.render({})).toThrow(ArgumentError)
    })

    test('a section the surface does not show raises an ArgumentError', () => {
      expect(() => PopupLayout.render({ values: { section: 'pairing', version: VERSION } })).toThrow(ArgumentError)
    })

    test.each(SURFACES)('in the %s, a section without a component is a Section titled with the section, with nothing in it, and the footer', async (surface, Layout) => {
      const { element } = await mountLayout(Layout, { section: 'downloads' })
      const section = element.querySelector('main [data-controller="yo-layout--section"]')

      expect(section.dataset.surface).toBe(surface)
      expect(titleOf(element)).toBe('Downloads')
      expect(section.lastElementChild.childElementCount).toBe(0)
      expect(element.querySelector('footer').textContent).toContain(VERSION)
    })

    test.each(SURFACES)('in the %s, the five sections are buttons, the current one marked', async (_, Layout) => {
      const { element } = await mountLayout(Layout, { section: 'notices' })
      const buttons = sectionButtonsOf(element)

      expect(buttons).toHaveLength(5)
      expect(buttons.filter(button => button.getAttribute('aria-current') === 'page')).toEqual([sectionButtonOf(element, 'Notices')])
    })

    test('a section with a component is given the cloud\'s state and the item', async () => {
      const { section } = await mountLayout(PopupLayout, { section: 'documents', item: 'd12', sampleSections: ['documents'] })

      expect(section().itemValue).toBe('d12')
      expect(section().cloudStateValue).toBe('connected')
    })
  })

  describe('#connect', () => {
    test('shows checking at once, then the state the cloud check gives', async () => {
      let answer
      checkConnectivity.mockReturnValue(new Promise(resolve => { answer = resolve }))
      const { element } = await mountLayout(PopupLayout)

      expect(stateOf(element)).toBe('checking')

      answer('noAccess')
      await settle()

      expect(stateOf(element)).toBe('noAccess')
    })

    test('a check the cloud fails shows not connected', async () => {
      checkConnectivity.mockRejectedValue(new BaseApi.ProtocolError('The cloud answered in a way YoLeo cannot read'))
      const { element, errors } = await mountLayout(PopupLayout)

      expect(stateOf(element)).toBe('notConnected')
      expect(errors).toEqual([])
    })

    test('a check that fails for another reason shows not connected too, and reports the error', async () => {
      checkConnectivity.mockRejectedValue(new TypeError('a bug'))
      const { element, errors } = await mountLayout(PopupLayout)

      expect(stateOf(element)).toBe('notConnected')
      expect(errors).toEqual([expect.any(TypeError)])
    })

    test('follows CloudStatusChanged', async () => {
      const { element, context } = await mountLayout(SidePanelLayout)

      context.publish(new CloudStatusChanged({ state: 'noAccess' }, { sender: 'manager' }))
      await settle()

      expect(stateOf(element)).toBe('noAccess')
    })

    test('says the page\'s language in the document', async () => {
      I18n.use('fr')
      await mountLayout(PopupLayout)

      expect(document.documentElement.lang).toBe('fr')
    })

    test.each(SURFACES)('in the %s, follows the page\'s language: the page renders again in place, in the new language', async (surface, Layout) => {
      const { element, section } = await mountLayout(Layout, { section: 'downloads', item: 'd12', sampleSections: ['downloads'] })
      const shown = section()
      expect(titleOf(element)).toBe('Sample')

      I18n.use('de')
      await settle()

      expect(titleOf(element)).toBe('Beispiel')
      expect(document.documentElement.lang).toBe('de')
      // the same section, with what the layout gave it: nothing started over
      expect(section()).toBe(shown)
      expect(shown.itemValue).toBe('d12')
      expect(stateOf(element)).toBe('connected')
    })
  })

  describe('#disconnect', () => {
    test('stops following CloudStatusChanged', async () => {
      const { element, layout, context } = await mountLayout(PopupLayout)
      element.remove()
      await settle()

      context.publish(new CloudStatusChanged({ state: 'noAccess' }, { sender: 'manager' }))

      expect(layout.cloudStateValue).toBe('connected')
    })

    test('stops following the page\'s language', async () => {
      const { element, layout } = await mountLayout(PopupLayout)
      element.remove()
      await settle()

      I18n.use('es')

      expect(layout.languageValue).toBe('en')
    })
  })

  describe('#checkConnection', () => {
    test('pressing the cloud status checks again, through checking', async () => {
      const { element } = await mountLayout(PopupLayout)
      let answer
      checkConnectivity.mockReturnValue(new Promise(resolve => { answer = resolve }))

      indicatorOf(element).querySelector('button').click()
      await settle()
      expect(stateOf(element)).toBe('checking')

      answer('connected')
      await settle()
      expect(stateOf(element)).toBe('connected')
    })
  })

  describe('#switchSection', () => {
    test.each(SURFACES)('in the %s, a rail button switches the section; the frame stays, and so does the focus', async (_, Layout) => {
      const { element } = await mountLayout(Layout, { section: 'documents' })
      const navigation = element.querySelector('nav')
      const main = element.querySelector('main')
      const pressed = sectionButtonOf(element, 'Notices')
      pressed.focus()

      pressed.click()
      await settle()

      expect(titleOf(element)).toBe('Notices')
      expect(sectionButtonOf(element, 'Notices').getAttribute('aria-current')).toBe('page')
      expect(element.querySelector('nav')).toBe(navigation)
      expect(element.querySelector('main')).toBe(main)
      expect(document.activeElement).toBe(pressed)
    })

    test('a section switches to another section and item, and the focus moves to its title', async () => {
      const { element, section } = await mountLayout(PopupLayout, { section: 'notices', sampleSections: ['notices', 'documents'] })

      section().switchTo({ section: 'documents', item: 'd12' })
      await settle()

      expect(section().itemValue).toBe('d12')
      expect(document.activeElement).toBe(element.querySelector('main h1'))
    })

    test('a switch to the section already shown leaves the next rail switch its focus', async () => {
      const { element, section } = await mountLayout(SidePanelLayout, { sampleSections: ['new-download'] })
      section().switchTo({ section: 'new-download' })
      await settle()
      const notices = sectionButtonOf(element, 'Notices')
      notices.focus()

      notices.click()
      await settle()

      expect(titleOf(element)).toBe('Notices')
      expect(document.activeElement).toBe(notices)
    })

    test.each([[PopupLayout, 'profile'], [PopupLayout, 'pairing'], [SidePanelLayout, 'pairing']])('in %p, %s opens the Manager there', async (Layout, managerSection) => {
      const { element, section } = await mountLayout(Layout, { section: 'documents', sampleSections: ['documents'] })

      section().switchTo({ section: managerSection, item: 'i1' })
      await settle()

      expect(openManager).toHaveBeenCalledWith({ section: managerSection, item: 'i1' })
      expect(titleOf(element)).toBe('Sample')
    })
  })

  describe('#openProfile', () => {
    test('the popup opens the Manager on the profile', async () => {
      const { element } = await mountLayout(PopupLayout, { section: 'notices' })

      element.querySelector('nav button[aria-labelledby*="-profile-tooltip-bubble"]').click()
      await settle()

      expect(openManager).toHaveBeenCalledWith({ section: 'profile', item: null })
    })
  })

  describe('.titleOf', () => {
    test('names every section the Manager shows', () => {
      ManagerLayout.sections.forEach(section => expect(ManagerLayout.titleOf(section)).toEqual(expect.stringMatching(/\S/)))
    })
  })
})
