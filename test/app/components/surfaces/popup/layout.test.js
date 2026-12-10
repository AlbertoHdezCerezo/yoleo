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
import { LayoutComponent } from '../../../../../src/app/components/surfaces/popup/layout_component.js'
import { ConfigurationsSectionComponent } from '../../../../../src/app/components/surfaces/popup/sections/configurations_section_component.js'
import { mountLayout, settle, unmountLayouts } from '../mount_layout.js'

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

describe('Surfaces.Popup.Layout', () => {
  describe('.sectionComponents', () => {
    test('draws the configurations section with the popup\'s ConfigurationsSection', () => {
      expect(LayoutComponent.sectionComponents).toEqual({ configurations: ConfigurationsSectionComponent })
    })
  })

  describe('#openInManager', () => {
    test('opens the Manager at the section, then closes the popup', async () => {
      const { section } = await mountLayout(LayoutComponent, { section: 'notices', sampleSections: ['notices'] })

      section().switchTo({ section: 'pairing' })
      await settle()

      expect(openManager).toHaveBeenCalledWith({ section: 'pairing', item: null })
      expect(window.close).toHaveBeenCalledTimes(1)
    })
  })

  describe('#connect', () => {
    test('with no account, keeps its section', async () => {
      showProfile.mockResolvedValue(null)
      const { element } = await mountLayout(LayoutComponent, { section: 'downloads' })

      expect(element.querySelector('main h1').textContent.trim()).toBe('Downloads')
    })
  })
})
