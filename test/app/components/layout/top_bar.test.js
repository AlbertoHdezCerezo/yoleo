/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { TopBarComponent } from '../../../../src/app/components/layout/top_bar_component.js'
import { BaseComponent, html } from '../../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import { restorePopoverMethods, stubPopoverMethods } from '../../../support/popover.js'
import * as Components from '../../../../src/app/components/index.js'

const TABS = [
  { values: { label: 'New download', icon: 'plus' }, attributes: { href: '#new-download' } },
  { values: { label: 'Downloads', icon: 'list', count: 4 }, current: true, attributes: { href: '#downloads' } },
  { values: { label: 'Documents', icon: 'file' }, attributes: { href: '#documents' } },
  { values: { label: 'Notices', icon: 'bell', count: 4 }, attributes: { href: '#notices' } },
  { values: { label: 'Configurations', icon: 'sliders' }, attributes: { href: '#configurations' } }
]
const SECTIONS = {
  values: { label: 'YoLeo', profileLabel: 'Profile and preferences' },
  slots: {
    tabs: TABS,
    cloudStatus: { values: { state: 'connected', label: 'reMarkable cloud: connected' } },
    avatar: { values: { name: 'Alberto Hernandez' } }
  }
}
const SETUP = {
  mode: 'setup',
  values: { label: 'YoLeo' },
  slots: { setupTitle: 'Set up', help: { attributes: { href: '#help' }, slots: { default: 'Help with set-up' } } }
}

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const componentsIn = (element, identifier) => [...element.querySelectorAll(`[data-controller="yo-${identifier}"]`)]
const profileButtonOf = element => element.querySelector(`#${element.id}-profile`)
const nameOf = element => element.getAttribute('aria-labelledby').split(' ')
  .map(id => element.ownerDocument.getElementById(id)?.textContent)
  .filter(text => text)
  .join(' ')

// A view's bar, which opens the profile when the avatar is pressed.
const opened = []
class Manager extends BaseComponent {
  static {
    this.identifier = 'yo-test--manager'
  }

  static template () {
    return html`${TopBarComponent.render({ ...SECTIONS, actions: { openProfile: this.boundMethodToChildComponent('openProfile') } })}`
  }

  openProfile () {
    opened.push('profile')
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const managers = []
const mountManager = async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  managers.push({ application, container })
  register(application, Components)
  application.register(Manager.identifier, Manager)
  render(Manager.render(), container)
  await application.start()
  return container.querySelector('nav')
}

beforeEach(stubPopoverMethods)
afterEach(restorePopoverMethods)
afterEach(() => {
  managers.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  opened.length = 0
})

describe('TopBar', () => {
  describe('.render', () => {
    test('sections renders a named nav with the wordmark, the tabs in order, the cloud status and the profile button', async () => {
      const { element } = await mount(TopBarComponent, SECTIONS)
      const tabs = componentsIn(element, 'layout--top-bar-tab')
      const [cloudStatus] = componentsIn(element, 'layout--cloud-status-indicator')
      const profile = profileButtonOf(element)

      expect(element.localName).toBe('nav')
      expect(element.getAttribute('aria-label')).toBe('YoLeo')
      expect(element.dataset.mode).toBe('sections')
      expect(element.firstElementChild.textContent).toBe('YoLeo')
      expect(tabs.map(tab => tab.getAttribute('href'))).toEqual(TABS.map(tab => tab.attributes.href))
      expect(tabs.map(tab => tab.getAttribute('aria-current'))).toEqual([null, 'page', null, null, null])
      expect(tabs.at(-1).nextElementSibling).toBe(cloudStatus)
      expect(cloudStatus.dataset.placement).toBe('topBar')
      expect(cloudStatus.classList).toContain('tw:ml-auto')
      expect(cloudStatus.nextElementSibling).toBe(profile)
      expect(element.lastElementChild).toBe(profile)
    })

    test('the profile button holds the 36px avatar and is named by profileLabel, through its tooltip, then the initials', async () => {
      const { element } = await mount(TopBarComponent, SECTIONS)
      const profile = profileButtonOf(element)
      const [avatar] = componentsIn(profile, 'ui--avatar')

      expect(profile.localName).toBe('button')
      expect(profile.getAttribute('type')).toBe('button')
      expect(nameOf(profile)).toBe('Profile and preferences AH')
      expect(avatar.getAttribute('aria-label')).toBe('Alberto Hernandez')
      expect(avatar.classList).toContain('tw:size-9')
      expect(avatar.classList).not.toContain('tw:size-8')
    })

    test('with a picture, the profile button is named by profileLabel alone', async () => {
      const picture = 'data:image/png;base64,iVBORw0KGgo='
      const { element } = await mount(TopBarComponent, { ...SECTIONS, slots: { ...SECTIONS.slots, avatar: { ...SECTIONS.slots.avatar, props: { src: picture } } } })

      expect(nameOf(profileButtonOf(element))).toBe('Profile and preferences')
    })

    test('setup renders the wordmark, the title and a muted help Link only', async () => {
      const { element } = await mount(TopBarComponent, SETUP)
      const [title, help] = [...element.children].slice(1)

      expect(element.localName).toBe('nav')
      expect(element.getAttribute('aria-label')).toBe('YoLeo')
      expect(element.children).toHaveLength(3)
      expect(element.firstElementChild.textContent).toBe('YoLeo')
      expect(title.textContent).toBe('Set up')
      expect(title.dataset.tone).toBe('muted')
      expect(help.dataset.controller).toBe('yo-ui--link')
      expect(help.dataset.variant).toBe('muted')
      expect(help.getAttribute('href')).toBe('#help')
      expect(help.textContent).toBe('Help with set-up')
      expect(componentsIn(element, 'layout--top-bar-tab')).toHaveLength(0)
      expect(componentsIn(element, 'layout--cloud-status-indicator')).toHaveLength(0)
      expect(profileButtonOf(element)).toBeNull()
    })
  })

  describe('#openProfile', () => {
    test('a press on the profile button runs the caller\'s method, also from a click on the avatar', async () => {
      const element = await mountManager()
      const profile = profileButtonOf(element)

      profile.click()
      componentsIn(profile, 'ui--avatar')[0].dispatchEvent(new window.MouseEvent('click', { bubbles: true }))

      expect(opened).toEqual(['profile', 'profile'])
    })

    test('a click on the profile tooltip, or anywhere else in the bar, never reaches the caller\'s method', async () => {
      const element = await mountManager()

      profileButtonOf(element).querySelector('[role="tooltip"]').click()
      element.click()
      componentsIn(element, 'layout--cloud-status-indicator')[0].click()

      expect(opened).toEqual([])
    })
  })

  describe('constructor', () => {
    test.each([
      ['sections without tabs', { ...SECTIONS, slots: { ...SECTIONS.slots, tabs: [] } }],
      ['sections without the cloud status', { ...SECTIONS, slots: { ...SECTIONS.slots, cloudStatus: undefined } }],
      ['sections without the avatar', { ...SECTIONS, slots: { ...SECTIONS.slots, avatar: undefined } }],
      ['sections without a profileLabel', { ...SECTIONS, values: { label: 'YoLeo' } }],
      ['setup without a title', { ...SETUP, slots: { help: SETUP.slots.help } }],
      ['setup without help', { ...SETUP, slots: { setupTitle: 'Set up' } }],
      ['without a label', { ...SETUP, values: {} }]
    ])('%s, raises an ArgumentError naming the bar', (_, args) => {
      const error = errorFrom(() => TopBarComponent.render(args))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-layout--top-bar')
    })

    test('setup needs none of the sections\' slots, and sections none of set-up\'s', () => {
      expect(errorFrom(() => TopBarComponent.render(SETUP))).toBeUndefined()
      expect(errorFrom(() => TopBarComponent.render(SECTIONS))).toBeUndefined()
    })
  })
})
