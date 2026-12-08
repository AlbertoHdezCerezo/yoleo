/**
 * @jest-environment jsdom
 */
import { PanelFrameComponent } from '../../../../src/app/components/layout/panel_frame_component.js'
import { html } from '../../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { mount } from '../../../support/components.js'

const RAIL = {
  values: { label: 'YoLeo', profileLabel: 'Profile and preferences' },
  slots: {
    avatar: { values: { name: 'Alberto Hernandez' } },
    items: [{ values: { label: 'Downloads', icon: 'list' }, current: true, attributes: { href: '#downloads' } }],
    cloudStatus: { values: { label: 'reMarkable cloud: connected' } }
  }
}
const HEADER = { slots: { title: 'Downloads' } }
const PINNED = { slots: { eyebrow: 'Now', default: 'Annual report 2025' } }
const BANNER = { variant: 'attention', slots: { heading: 'Not connected to the reMarkable cloud' } }
const CONTENT = html`<ul><li>Annual report 2025</li><li>Attention is all you need</li></ul>`
const FOOTER = { values: { version: '0.1.0' }, slots: { default: 'Not an official reMarkable product' } }
const SLOTS = { rail: RAIL, header: HEADER, default: CONTENT, footer: FOOTER }

const FRAME = ['tw:h-full', 'tw:flex', 'tw:flex-col', 'tw:bg-page', 'tw:text-ink', 'tw:font-ui']
const ROW = ['tw:flex-1', 'tw:flex', 'tw:min-h-0']
const MAIN = ['tw:flex-1', 'tw:flex', 'tw:flex-col', 'tw:min-w-0']
const CONTENT_SCROLLER = ['tw:relative', 'tw:flex-1', 'tw:overflow-y-auto']

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const componentOf = (element, name) => element.querySelector(`[data-component="${name}"]`)
const mainOf = element => element.querySelector('main')
const contentOf = element => mainOf(element).lastElementChild

describe('PanelFrame', () => {
  describe('.render', () => {
    test('renders a div that fills its parent, with the rail and main side by side, then the footer', async () => {
      const { element } = await mount(PanelFrameComponent, { slots: SLOTS })
      const [row, footer] = element.children

      expect(element.localName).toBe('div')
      expect(element.dataset.component).toBe('layout--panel-frame')
      expect([...element.classList]).toEqual(expect.arrayContaining(FRAME))
      expect(element.children).toHaveLength(2)
      expect([...row.classList]).toEqual(expect.arrayContaining(ROW))
      expect([...row.children].map(child => child.localName)).toEqual(['nav', 'main'])
      expect(row.firstElementChild.dataset.component).toBe('layout--nav-rail')
      expect(footer.localName).toBe('footer')
      expect(footer.dataset.component).toBe('layout--app-footer')
    })

    test('main holds the small header, with its h1, then the content, which scrolls', async () => {
      const { element } = await mount(PanelFrameComponent, { slots: SLOTS })
      const main = mainOf(element)
      const [header, content] = main.children

      expect([...main.classList]).toEqual(expect.arrayContaining(MAIN))
      expect(main.children).toHaveLength(2)
      expect(header.dataset.component).toBe('layout--section-header')
      expect(header.dataset.size).toBe('small')
      expect(header.querySelector('h1').textContent).toBe('Downloads')
      expect([...content.classList]).toEqual(expect.arrayContaining(CONTENT_SCROLLER))
      expect(content.querySelector('ul').textContent).toBe('Annual report 2025Attention is all you need')
    })

    test('makes the header small, whatever size the caller passes', async () => {
      const { element } = await mount(PanelFrameComponent, { slots: { ...SLOTS, header: { ...HEADER, size: 'large' } } })

      expect(componentOf(element, 'layout--section-header').dataset.size).toBe('small')
    })

    test('only the content scrolls', async () => {
      const { element } = await mount(PanelFrameComponent, { slots: SLOTS })
      const scrollers = [...element.querySelectorAll('*')].filter(child => child.classList.contains('tw:overflow-y-auto'))

      expect(scrollers).toEqual([contentOf(element)])
    })

    test.each([
      ['by default, the popup', {}, 'popup'],
      ['the popup', { surface: 'popup' }, 'popup'],
      ['the side panel', { surface: 'sidePanel' }, 'sidePanel']
    ])('%s: writes its surface and passes it on to the footer', async (_, args, surface) => {
      const { element } = await mount(PanelFrameComponent, { ...args, slots: SLOTS })

      expect(element.dataset.surface).toBe(surface)
      expect(componentOf(element, 'layout--app-footer').dataset.surface).toBe(surface)
    })

    test('the footer shows the caller\'s version and words', async () => {
      const { element } = await mount(PanelFrameComponent, { slots: SLOTS })
      const footer = componentOf(element, 'layout--app-footer')

      expect(footer.textContent).toContain('0.1.0')
      expect(footer.textContent).toContain('Not an official reMarkable product')
    })

    test('in the side panel, renders the pinned block after the header, above the content', async () => {
      const { element } = await mount(PanelFrameComponent, { surface: 'sidePanel', slots: { ...SLOTS, pinned: PINNED } })
      const [header, pinned, content] = mainOf(element).children

      expect(header.dataset.component).toBe('layout--section-header')
      expect(pinned.dataset.component).toBe('layout--side-panel-pinned-area')
      expect(pinned.textContent).toContain('Annual report 2025')
      expect(content).toBe(contentOf(element))
    })

    test.each([
      ['left out', {}],
      ['empty', { pinned: null }]
    ])('in the side panel, with the pinned block %s, main holds only the header and the content', async (_, pinned) => {
      const { element } = await mount(PanelFrameComponent, { surface: 'sidePanel', slots: { ...SLOTS, ...pinned } })

      expect(mainOf(element).children).toHaveLength(2)
      expect(componentOf(element, 'layout--side-panel-pinned-area')).toBeNull()
    })

    test('renders the banner flush, at the top of the content, before the section\'s own', async () => {
      const { element } = await mount(PanelFrameComponent, { slots: { ...SLOTS, banner: BANNER } })
      const content = contentOf(element)
      const [banner, list] = content.children

      expect(banner.dataset.component).toBe('ui--banner')
      expect(banner.dataset.flush).toBe('true')
      expect(banner.dataset.variant).toBe('attention')
      expect(banner.querySelector('h2').textContent).toBe('Not connected to the reMarkable cloud')
      expect(list.localName).toBe('ul')
    })

    test('in the side panel, renders the banner under the pinned block', async () => {
      const { element } = await mount(PanelFrameComponent, { surface: 'sidePanel', slots: { ...SLOTS, pinned: PINNED, banner: BANNER } })
      const [, pinned, content] = mainOf(element).children

      expect(pinned.dataset.component).toBe('layout--side-panel-pinned-area')
      expect(content.firstElementChild.dataset.component).toBe('ui--banner')
    })

    test.each([
      ['left out', {}],
      ['empty', { banner: null }]
    ])('with the banner %s, the content holds only the section\'s own', async (_, banner) => {
      const { element } = await mount(PanelFrameComponent, { slots: { ...SLOTS, ...banner } })

      expect(componentOf(element, 'ui--banner')).toBeNull()
      expect(contentOf(element).children).toHaveLength(1)
    })

    test.each([
      ['by default', {}],
      ['in the popup', { surface: 'popup' }]
    ])('refuses a pinned block %s', (_, args) => {
      const error = errorFrom(() => PanelFrameComponent.render({ ...args, slots: { ...SLOTS, pinned: PINNED } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-layout--panel-frame')
    })

    test.each([
      ['a missing rail', 'rail'],
      ['a missing header', 'header'],
      ['missing content', 'default'],
      ['a missing footer', 'footer']
    ])('refuses %s', (_, slot) => {
      const { [slot]: _missing, ...slots } = SLOTS
      const error = errorFrom(() => PanelFrameComponent.render({ slots }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-layout--panel-frame')
    })

    test('refuses a tag other than div', () => {
      const error = errorFrom(() => PanelFrameComponent.render({ tag: 'section', slots: SLOTS }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-layout--panel-frame')
    })

    test('refuses a header its SectionHeader refuses', () => {
      const error = errorFrom(() => PanelFrameComponent.render({ slots: { ...SLOTS, header: { slots: {} } } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-layout--section-header')
    })
  })
})
