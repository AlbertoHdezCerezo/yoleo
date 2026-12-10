/**
 * @jest-environment jsdom
 */
import { jest } from '@jest/globals'
import { Application } from '@hotwired/stimulus'
import * as Components from '../../../../../src/app/components/index.js'
import { ConnectivityCheckManager } from '../../../../../src/app/managers/cloud/connectivity_check_manager.js'
import { ShowManager } from '../../../../../src/app/managers/profile/show_manager.js'
import { ManagerTab } from '../../../../../src/lib/browser/manager_tab.js'
import { register } from '../../../../../src/lib/ui_framework/registry.js'
import { restorePopoverMethods, stubPopoverMethods } from '../../../../support/popover.js'
import { LayoutComponent } from '../../../../../src/app/components/surfaces/manager/layout_component.js'
import { PairingSectionComponent } from '../../../../../src/app/components/surfaces/manager/sections/pairing_section_component.js'
import { mountLayout, settle, titleOf, unmountLayouts } from '../mount_layout.js'

let openManager
let showProfile

beforeAll(() => {
  register(new Application(), Components)
})

beforeEach(() => {
  stubPopoverMethods()
  jest.spyOn(ConnectivityCheckManager, 'call').mockResolvedValue('connected')
  showProfile = jest.spyOn(ShowManager, 'call').mockResolvedValue({ id: 'account-fixture' })
  openManager = jest.spyOn(ManagerTab, 'open').mockResolvedValue()
  jest.spyOn(window, 'close').mockImplementation(() => {})
})

afterEach(() => {
  unmountLayouts()
  document.title = ''
  jest.restoreAllMocks()
  restorePopoverMethods()
})

describe('Surfaces.Manager.Layout', () => {
  describe('.render', () => {
    test('draws ManagerPage with the top bar', async () => {
      const { element } = await mountLayout(LayoutComponent, { section: 'configurations' })

      expect(element.querySelector('[data-controller="yo-layout--top-bar"]')).not.toBeNull()
      expect(element.querySelector('[data-controller="yo-layout--manager-page"]')).not.toBeNull()
    })

    test('opens on the profile or the wizard, with no tab current', async () => {
      const { element } = await mountLayout(LayoutComponent, { section: 'profile' })

      expect(titleOf(element)).toBe('Profile and preferences')
      expect(element.querySelector('nav [aria-current="page"]')).toBeNull()
    })

    test('draws the wizard on the set-up page: the top bar with only its help, which opens in a new tab', async () => {
      const { element } = await mountLayout(LayoutComponent, { section: 'pairing' })

      expect(element.querySelector('[data-controller="yo-layout--manager-page"]').dataset.mode).toBe('setup')
      expect(element.querySelector('[data-controller="yo-layout--top-bar"]').dataset.mode).toBe('setup')
      expect(element.querySelector('nav [data-controller~="yo-layout--top-bar-tab"]')).toBeNull()
      expect(element.querySelector('nav a').getAttribute('target')).toBe('_blank')
    })

    test('draws every other section on the sections\' page', async () => {
      const { element } = await mountLayout(LayoutComponent, { section: 'profile' })

      expect(element.querySelector('[data-controller="yo-layout--manager-page"]').dataset.mode).toBe('section')
    })
  })

  describe('.sectionComponents', () => {
    test('the wizard is the pairing section', () => {
      expect(LayoutComponent.sectionComponents.pairing).toBe(PairingSectionComponent)
    })
  })

  describe('#connect', () => {
    test('with no account, opens on the set-up wizard', async () => {
      showProfile.mockResolvedValue(null)
      const { element } = await mountLayout(LayoutComponent, { section: 'downloads' })

      expect(titleOf(element)).toBe('Set up')
    })

    test('with an account, keeps its section', async () => {
      const { element } = await mountLayout(LayoutComponent, { section: 'downloads' })

      expect(titleOf(element)).toBe('Downloads')
    })
  })

  describe('#sectionValueChanged', () => {
    test('the tab\'s title names the section, and follows it', async () => {
      const { element } = await mountLayout(LayoutComponent, { section: 'notices' })
      expect(document.title).toBe('Notices · YoLeo')

      element.querySelector('nav button[data-controller~="yo-layout--top-bar-tab"]').click()
      await settle()

      expect(document.title).toBe('New download · YoLeo')
    })
  })

  describe('#switchSection', () => {
    test('shows the wizard itself, opening no other Manager', async () => {
      const { element, section } = await mountLayout(LayoutComponent, { section: 'notices', sampleSections: ['notices'] })

      section().switchTo({ section: 'pairing' })
      await settle()

      expect(openManager).not.toHaveBeenCalled()
      expect(titleOf(element)).toBe('Set up')
    })
  })

  describe('#openProfile', () => {
    test('shows the profile, and the focus stays on the avatar', async () => {
      const { element } = await mountLayout(LayoutComponent, { section: 'notices' })
      const avatarButton = element.querySelector('nav button[aria-labelledby*="-profile-tooltip-bubble"]')
      avatarButton.focus()

      avatarButton.click()
      await settle()

      expect(titleOf(element)).toBe('Profile and preferences')
      expect(document.activeElement).toBe(avatarButton)
    })
  })
})
