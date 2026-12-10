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
import { LayoutComponent } from '../../../../../src/app/components/surfaces/side_panel/layout_component.js'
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

describe('Surfaces.SidePanel.Layout', () => {
  describe('.sectionComponents', () => {
    test('draws New download with its own section', () => {
      expect(LayoutComponent.sectionComponents['new-download']).toBe(Components.Surfaces.SidePanel.Sections.NewDownloadSection)
    })
  })

  describe('#openInManager', () => {
    test('opens the Manager at the section, and stays open', async () => {
      const { element } = await mountLayout(LayoutComponent, { section: 'notices' })

      element.querySelector('nav button[aria-labelledby*="-profile-tooltip-bubble"]').click()
      await settle()

      expect(openManager).toHaveBeenCalledWith({ section: 'profile', item: null })
      expect(window.close).not.toHaveBeenCalled()
      expect(showProfile).not.toHaveBeenCalled()
    })
  })
})
