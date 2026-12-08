/**
 * @jest-environment jsdom
 */
import { ManagerPageComponent } from '../../../../src/app/components/layout/manager_page_component.js'
import { html } from '../../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { mount } from '../../../support/components.js'

const AREAS_BAR = {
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
const HEADER = { slots: { title: 'Downloads' } }
const BANNER = { variant: 'attention', slots: { heading: 'Not connected to the reMarkable cloud' } }
const CONTENT = html`<div class="list-detail">Annual report 2025</div>`
const CARD = html`<section class="card"><h1>Connect YoLeo to your reMarkable</h1></section>`
const FOOTER = { values: { version: '0.1.0' }, slots: { default: 'Not an official reMarkable product' } }

const AREA = { slots: { topBar: AREAS_BAR, header: HEADER, default: CONTENT, footer: FOOTER } }
const SETUP = { mode: 'setup', slots: { topBar: SETUP_BAR, default: CARD, footer: FOOTER } }

const PAGE = ['tw:h-full', 'tw:flex', 'tw:flex-col', 'tw:bg-page', 'tw:text-ink', 'tw:font-ui']
const COLUMN_HOLDER = ['tw:relative', 'tw:flex-1', 'tw:flex', 'tw:justify-center', 'tw:min-h-0']
const COLUMN = ['tw:w-[1120px]', 'tw:max-w-full', 'tw:flex', 'tw:flex-col']
const CONTENT_HOLDER = ['tw:flex-1', 'tw:flex', 'tw:min-h-0']
const SETUP_AREA = ['tw:flex-1', 'tw:flex', 'tw:items-center', 'tw:justify-center', 'tw:min-h-0', 'tw:bg-sunk']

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
      const { element } = await mount(ManagerPageComponent, AREA)

      expect(element.localName).toBe('div')
      expect(element.dataset.component).toBe('layout--manager-page')
      expect(element.dataset.mode).toBe('section')
      expect([...element.classList]).toEqual(expect.arrayContaining(PAGE))
    })

    describe('in an section', () => {
      test('renders the TopBar, the centred column holding main, and the footer, in that order', async () => {
        const { element } = await mount(ManagerPageComponent, AREA)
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

      test('main holds the large header, then the content in a holder that fills the height left', async () => {
        const { element } = await mount(ManagerPageComponent, AREA)
        const main = element.querySelector('main')
        const [header, contentHolder] = main.children

        expect(main.children).toHaveLength(2)
        expect(header.dataset.component).toBe('layout--section-header')
        expect(header.dataset.size).toBe('large')
        expect(header.querySelector('h1').textContent).toBe('Downloads')
        expect([...contentHolder.classList]).toEqual(expect.arrayContaining(CONTENT_HOLDER))
        expect(contentHolder.querySelector('.list-detail').textContent).toBe('Annual report 2025')
      })

      test('the header is large whatever size the caller passes', async () => {
        const { element } = await mount(ManagerPageComponent, withSlots(AREA, { header: { ...HEADER, size: 'small' } }))

        expect(componentIn(element, 'layout--section-header').dataset.size).toBe('large')
      })

      test('the header\'s title is the page\'s only h1', async () => {
        const { element } = await mount(ManagerPageComponent, withSlots(AREA, { banner: BANNER }))

        expect([...element.querySelectorAll('h1')].map(heading => heading.textContent)).toEqual(['Downloads'])
      })

      test('the banner is flush whatever the caller passes', async () => {
        const { element } = await mount(ManagerPageComponent, withSlots(AREA, { banner: { ...BANNER, flush: false } }))

        expect(componentIn(element, 'ui--banner').dataset.flush).toBe('true')
      })

      test('renders a banner flush between the header and the content', async () => {
        const { element } = await mount(ManagerPageComponent, withSlots(AREA, { banner: BANNER }))
        const [header, banner, contentHolder] = element.querySelector('main').children

        expect(header.dataset.component).toBe('layout--section-header')
        expect(banner.dataset.component).toBe('ui--banner')
        expect(banner.dataset.flush).toBe('true')
        expect(banner.dataset.variant).toBe('attention')
        expect(banner.querySelector('h2').textContent).toBe('Not connected to the reMarkable cloud')
        expect([...contentHolder.classList]).toEqual(expect.arrayContaining(CONTENT_HOLDER))
      })

      test.each([
        ['no banner', {}],
        ['an empty banner', { banner: null }]
      ])('with %s, main holds only the header and the content', async (_, slots) => {
        const { element } = await mount(ManagerPageComponent, withSlots(AREA, slots))

        expect(element.querySelector('main').children).toHaveLength(2)
        expect(componentIn(element, 'ui--banner')).toBeNull()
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
        expect([...main.classList]).toEqual(expect.arrayContaining(SETUP_AREA))
        expect(main.children).toHaveLength(1)
        expect(main.firstElementChild.className).toBe('card')
        expect(footer.dataset.component).toBe('layout--app-footer')
      })

      test('has no section header: the card\'s heading is the page\'s only h1', async () => {
        const { element } = await mount(ManagerPageComponent, SETUP)

        expect(componentIn(element, 'layout--section-header')).toBeNull()
        expect([...element.querySelectorAll('h1')].map(heading => heading.textContent)).toEqual(['Connect YoLeo to your reMarkable'])
      })
    })

    test.each([
      ['an section', AREA],
      ['set-up', SETUP]
    ])('in %s, has one navigation, one main and one footer', async (_, args) => {
      const { element } = await mount(ManagerPageComponent, args)

      expect(element.querySelectorAll('nav')).toHaveLength(1)
      expect(element.querySelectorAll('main')).toHaveLength(1)
      expect(element.querySelectorAll('footer')).toHaveLength(1)
    })

    test.each([
      ['an section', AREA],
      ['set-up', SETUP]
    ])('in %s, renders the footer on the Manager surface, whatever the caller passes', async (_, args) => {
      const { element } = await mount(ManagerPageComponent, withSlots(args, { footer: { ...FOOTER, surface: 'popup' } }))
      const footer = componentIn(element, 'layout--app-footer')

      expect(footer.dataset.surface).toBe('manager')
      expect(footer.textContent).toContain('0.1.0')
    })

    test.each([
      ['an section without a header', withSlots(AREA, { header: undefined })],
      ['an section without a top bar', withSlots(AREA, { topBar: undefined })],
      ['an section without content', withSlots(AREA, { default: undefined })],
      ['an section without a footer', withSlots(AREA, { footer: undefined })],
      ['set-up with a header', withSlots(SETUP, { header: HEADER })],
      ['set-up with a banner', withSlots(SETUP, { banner: BANNER })],
      ['set-up without a top bar', withSlots(SETUP, { topBar: undefined })],
      ['set-up without content', withSlots(SETUP, { default: undefined })],
      ['set-up without a footer', withSlots(SETUP, { footer: undefined })],
      ['a mode it does not have', { ...AREA, mode: 'popup' }],
      ['a tag other than div', { ...AREA, tag: 'main' }]
    ])('refuses %s', (_, args) => {
      const error = errorFrom(() => ManagerPageComponent.render(args))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-layout--manager-page')
    })

    test('refuses a header without a title, through SectionHeader', () => {
      const error = errorFrom(() => ManagerPageComponent.render(withSlots(AREA, { header: { slots: {} } })))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-layout--section-header')
    })
  })
})
