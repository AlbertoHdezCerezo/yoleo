/**
 * @jest-environment jsdom
 */
import { ManagerPageComponent } from '../../../../src/app/components/layout/manager_page_component.js'
import { html } from '../../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { mount } from '../../../support/components.js'

const SECTIONS_BAR = {
  values: { label: 'YoLeo', profileLabel: 'Profile and preferences' },
  slots: {
    tabs: [
      { values: { label: 'New download', icon: 'plus' }, attributes: { href: '#new-download' } },
      { values: { label: 'Downloads', icon: 'list', count: 4 }, current: true, attributes: { href: '#downloads' } }
    ],
    cloudStatus: { values: { state: 'connected', label: 'reMarkable cloud: connected' } },
    avatar: { values: { name: 'Alberto Hernandez' } }
  }
}
const SETUP_BAR = {
  mode: 'setup',
  values: { label: 'YoLeo' },
  slots: { setupTitle: 'Set up', help: { attributes: { href: '#help' }, slots: { default: 'Help with set-up' } } }
}
const SECTION_CONTENT = html`<div class="section-fixture"><h1>Downloads</h1></div>`
const CARD = html`<section class="card"><h1>Connect YoLeo to your reMarkable</h1></section>`
const FOOTER = { values: { version: '0.1.0' }, slots: { default: 'Not an official reMarkable product' } }

const SECTION = { slots: { topBar: SECTIONS_BAR, default: SECTION_CONTENT, footer: FOOTER } }
const SETUP = { mode: 'setup', slots: { topBar: SETUP_BAR, default: CARD, footer: FOOTER } }

// The anchor a Dialog opens centred over, scoped to this frame.
const PAGE = ['tw:h-full', 'tw:flex', 'tw:flex-col', 'tw:bg-page', 'tw:text-ink', 'tw:font-ui',
  'tw:[anchor-name:--yo-dialog-container]', 'tw:[anchor-scope:--yo-dialog-container]']
const COLUMN_HOLDER = ['tw:relative', 'tw:flex-1', 'tw:flex', 'tw:justify-center', 'tw:min-h-0']
const COLUMN = ['tw:w-[1120px]', 'tw:max-w-full', 'tw:flex', 'tw:flex-col']
const SETUP_MAIN = ['tw:flex-1', 'tw:flex', 'tw:items-center', 'tw:justify-center', 'tw:min-h-0', 'tw:bg-sunk']

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const withSlots = (args, slots) => ({ ...args, slots: { ...args.slots, ...slots } })
const componentIn = (element, identifier) => element.querySelector(`[data-component="${identifier}"]`)

describe('ManagerPage', () => {
  describe('.render', () => {
    test('renders a div that fills its parent\'s height as a column on the page colour', async () => {
      const { element } = await mount(ManagerPageComponent, SECTION)

      expect(element.localName).toBe('div')
      expect(element.dataset.component).toBe('layout--manager-page')
      expect(element.dataset.mode).toBe('section')
      expect([...element.classList]).toEqual(expect.arrayContaining(PAGE))
    })

    describe('with a section', () => {
      test('renders the TopBar, the centred column holding main, and the footer, in that order', async () => {
        const { element } = await mount(ManagerPageComponent, SECTION)
        const [topBar, holder, footer] = element.children

        expect(element.children).toHaveLength(3)
        expect(topBar.dataset.component).toBe('layout--top-bar')
        expect(topBar.localName).toBe('nav')
        expect([...holder.classList]).toEqual(expect.arrayContaining(COLUMN_HOLDER))
        expect(holder.children).toHaveLength(1)
        expect(holder.firstElementChild.localName).toBe('main')
        expect([...holder.firstElementChild.classList]).toEqual(expect.arrayContaining(COLUMN))
        expect(footer.dataset.component).toBe('layout--app-footer')
        expect(footer.localName).toBe('footer')
      })

      test('main holds the section', async () => {
        const { element } = await mount(ManagerPageComponent, SECTION)
        const main = element.querySelector('main')

        expect(main.children).toHaveLength(1)
        expect(main.firstElementChild.classList.contains('section-fixture')).toBe(true)
      })
    })

    describe('in set-up', () => {
      test('renders the TopBar, main with the content centred on the sunk background, and the footer', async () => {
        const { element } = await mount(ManagerPageComponent, SETUP)
        const [topBar, main, footer] = element.children

        expect(element.dataset.mode).toBe('setup')
        expect(element.children).toHaveLength(3)
        expect(topBar.dataset.component).toBe('layout--top-bar')
        expect(topBar.dataset.mode).toBe('setup')
        expect(main.localName).toBe('main')
        expect([...main.classList]).toEqual(expect.arrayContaining(SETUP_MAIN))
        expect(main.children).toHaveLength(1)
        expect(main.firstElementChild.className).toBe('card')
        expect(footer.dataset.component).toBe('layout--app-footer')
      })

      test('the card\'s heading is the page\'s only h1', async () => {
        const { element } = await mount(ManagerPageComponent, SETUP)

        expect([...element.querySelectorAll('h1')].map(heading => heading.textContent)).toEqual(['Connect YoLeo to your reMarkable'])
      })
    })

    test.each([
      ['a section', SECTION],
      ['set-up', SETUP]
    ])('in %s, has one navigation, one main and one footer', async (_, args) => {
      const { element } = await mount(ManagerPageComponent, args)

      expect(element.querySelectorAll('nav')).toHaveLength(1)
      expect(element.querySelectorAll('main')).toHaveLength(1)
      expect(element.querySelectorAll('footer')).toHaveLength(1)
    })

    test.each([
      ['a section', SECTION],
      ['set-up', SETUP]
    ])('in %s, renders the footer on the Manager surface, whatever the caller passes', async (_, args) => {
      const { element } = await mount(ManagerPageComponent, withSlots(args, { footer: { ...FOOTER, surface: 'popup' } }))
      const footer = componentIn(element, 'layout--app-footer')

      expect(footer.dataset.surface).toBe('manager')
      expect(footer.textContent).toContain('0.1.0')
    })

    test.each([
      ['a section without a top bar', withSlots(SECTION, { topBar: undefined })],
      ['a section without content', withSlots(SECTION, { default: undefined })],
      ['a section without a footer', withSlots(SECTION, { footer: undefined })],
      ['set-up without a top bar', withSlots(SETUP, { topBar: undefined })],
      ['set-up without content', withSlots(SETUP, { default: undefined })],
      ['set-up without a footer', withSlots(SETUP, { footer: undefined })],
      ['a mode it does not have', { ...SECTION, mode: 'area' }],
      ['a tag other than div', { ...SECTION, tag: 'main' }]
    ])('refuses %s', (_, args) => {
      const error = errorFrom(() => ManagerPageComponent.render(args))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-layout--manager-page')
    })
  })
})
