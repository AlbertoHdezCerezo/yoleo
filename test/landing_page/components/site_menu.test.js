/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import * as Ui from '../../../src/lib/ui_framework/components/index.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import * as Webpage from '../../../landing_page/components/index.js'
import { SiteMenuComponent } from '../../../landing_page/components/site_menu_component.js'
import { isPopoverOpen, restorePopoverMethods, stubPopoverMethods } from '../../support/popover.js'

const LINKS = [
  { attributes: { href: '#features' }, slots: { default: 'Features' } },
  { attributes: { href: 'bitacora/' }, slots: { default: 'Bitácora' } }
]

// The browser fires toggle events in a task of their own.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

/** @type {Application | undefined} */
let application

// The test's own mount: test/support/components.js registers the extension's components, not the landing page's.
const mount = async (args) => {
  const container = document.createElement('div')
  document.body.append(container)
  application = new Application(container)
  register(application, { Ui, Webpage })
  render(SiteMenuComponent.render(args), container)
  await application.start()
  return container.firstElementChild
}

beforeEach(stubPopoverMethods)
afterEach(() => {
  application.stop()
  document.body.replaceChildren()
  restorePopoverMethods()
})

describe('SiteMenu', () => {
  describe('.render', () => {
    test('draws a Menu button that opens a sheet with the links', async () => {
      const element = await mount({ slots: { links: LINKS } })
      const sheet = element.querySelector('nav[popover]')
      const [menuButton, closeButton] = element.querySelectorAll('button[popovertarget]')

      expect(sheet.getAttribute('aria-label')).toBe('Menu')
      expect(menuButton.getAttribute('popovertarget')).toBe(sheet.id)
      expect(menuButton.closest('nav')).toBeNull()
      expect(closeButton.getAttribute('popovertarget')).toBe(sheet.id)
      expect(closeButton.getAttribute('popovertargetaction')).toBe('hide')
      expect([...sheet.querySelectorAll('a')].map(link => link.getAttribute('href'))).toEqual(['#features', 'bitacora/'])
    })
  })

  describe('#close', () => {
    test('closes the sheet once one of its links is followed', async () => {
      const element = await mount({ slots: { links: LINKS } })
      const sheet = element.querySelector('nav[popover]')
      element.querySelector('button[popovertarget]').click()
      await nextTick()
      expect(isPopoverOpen(sheet)).toBe(true)

      sheet.querySelector('a[href="#features"]').click()
      await nextTick()

      expect(isPopoverOpen(sheet)).toBe(false)
    })
  })
})
