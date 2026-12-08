/**
 * @jest-environment jsdom
 */
import { SectionComponent } from '../../../../src/app/components/layout/section_component.js'
import { html } from '../../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { mount } from '../../../support/components.js'

const HEADER = { slots: { title: 'Downloads' } }
const PINNED = { slots: { eyebrow: 'Now', default: 'Annual report 2025' } }
const BANNER = { variant: 'attention', slots: { heading: 'Not connected to the reMarkable cloud' } }
const CONTENT = html`<ul><li>Annual report 2025</li><li>Attention is all you need</li></ul>`
const SLOTS = { header: HEADER, default: CONTENT }

const SECTION = ['tw:flex-1', 'tw:flex', 'tw:flex-col', 'tw:min-h-0']
const CONTENT_SCROLLER = ['tw:relative', 'tw:flex-1', 'tw:overflow-y-auto']
const CONTENT_HOLDER = ['tw:flex-1', 'tw:flex', 'tw:min-h-0']

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const componentOf = (element, name) => element.querySelector(`[data-component="${name}"]`)
const contentOf = element => element.lastElementChild

describe('Section', () => {
  describe('.render', () => {
    test('renders a div that fills the height left, as a column', async () => {
      const { element } = await mount(SectionComponent, { slots: SLOTS })

      expect(element.localName).toBe('div')
      expect(element.dataset.component).toBe('layout--section')
      expect(element.dataset.surface).toBe('popup')
      expect([...element.classList]).toEqual(expect.arrayContaining(SECTION))
    })

    describe('in the popup and the side panel', () => {
      test.each([['popup'], ['sidePanel']])('in the %s, holds the small header, with its h1, then the content, which scrolls', async (surface) => {
        const { element } = await mount(SectionComponent, { surface, slots: SLOTS })
        const [header, content] = element.children

        expect(element.children).toHaveLength(2)
        expect(header.dataset.component).toBe('layout--section-header')
        expect(header.dataset.size).toBe('small')
        expect(header.querySelector('h1').textContent).toBe('Downloads')
        expect([...content.classList]).toEqual(expect.arrayContaining(CONTENT_SCROLLER))
        expect(content.querySelector('ul').textContent).toBe('Annual report 2025Attention is all you need')
      })

      test('makes the header small, whatever size the caller passes', async () => {
        const { element } = await mount(SectionComponent, { slots: { ...SLOTS, header: { ...HEADER, size: 'large' } } })

        expect(componentOf(element, 'layout--section-header').dataset.size).toBe('small')
      })

      test('only the content scrolls', async () => {
        const { element } = await mount(SectionComponent, { slots: SLOTS })
        const scrollers = [...element.querySelectorAll('*')].filter(child => child.classList.contains('tw:overflow-y-auto'))

        expect(scrollers).toEqual([contentOf(element)])
      })

      test('in the side panel, renders the pinned block after the header, above the content', async () => {
        const { element } = await mount(SectionComponent, { surface: 'sidePanel', slots: { ...SLOTS, pinned: PINNED } })
        const [header, pinned, content] = element.children

        expect(header.dataset.component).toBe('layout--section-header')
        expect(pinned.dataset.component).toBe('layout--side-panel-pinned-area')
        expect(pinned.textContent).toContain('Annual report 2025')
        expect(content).toBe(contentOf(element))
      })

      test.each([
        ['left out', {}],
        ['empty', { pinned: null }]
      ])('in the side panel, with the pinned block %s, holds only the header and the content', async (_, pinned) => {
        const { element } = await mount(SectionComponent, { surface: 'sidePanel', slots: { ...SLOTS, ...pinned } })

        expect(element.children).toHaveLength(2)
        expect(componentOf(element, 'layout--side-panel-pinned-area')).toBeNull()
      })

      test('renders the banner flush, at the top of the content, before the section\'s own', async () => {
        const { element } = await mount(SectionComponent, { slots: { ...SLOTS, banner: BANNER } })
        const [banner, list] = contentOf(element).children

        expect(banner.dataset.component).toBe('ui--banner')
        expect(banner.dataset.flush).toBe('true')
        expect(banner.dataset.variant).toBe('attention')
        expect(banner.querySelector('h2').textContent).toBe('Not connected to the reMarkable cloud')
        expect(list.localName).toBe('ul')
      })

      test('in the side panel, renders the banner under the pinned block', async () => {
        const { element } = await mount(SectionComponent, { surface: 'sidePanel', slots: { ...SLOTS, pinned: PINNED, banner: BANNER } })
        const [, pinned, content] = element.children

        expect(pinned.dataset.component).toBe('layout--side-panel-pinned-area')
        expect(content.firstElementChild.dataset.component).toBe('ui--banner')
      })

      test.each([
        ['left out', {}],
        ['empty', { banner: null }]
      ])('with the banner %s, the content holds only the section\'s own', async (_, banner) => {
        const { element } = await mount(SectionComponent, { slots: { ...SLOTS, ...banner } })

        expect(componentOf(element, 'ui--banner')).toBeNull()
        expect(contentOf(element).children).toHaveLength(1)
      })
    })

    describe('in the Manager', () => {
      test('holds the large header, then the content in a holder that fills the height left', async () => {
        const { element } = await mount(SectionComponent, { surface: 'manager', slots: SLOTS })
        const [header, content] = element.children

        expect(element.children).toHaveLength(2)
        expect(header.dataset.component).toBe('layout--section-header')
        expect(header.dataset.size).toBe('large')
        expect(header.querySelector('h1').textContent).toBe('Downloads')
        expect([...content.classList]).toEqual(expect.arrayContaining(CONTENT_HOLDER))
        expect(content.querySelector('ul')).not.toBeNull()
      })

      test('makes the header large, whatever size the caller passes', async () => {
        const { element } = await mount(SectionComponent, { surface: 'manager', slots: { ...SLOTS, header: { ...HEADER, size: 'small' } } })

        expect(componentOf(element, 'layout--section-header').dataset.size).toBe('large')
      })

      test('renders the banner flush between the header and the content, whatever the caller passes', async () => {
        const { element } = await mount(SectionComponent, { surface: 'manager', slots: { ...SLOTS, banner: { ...BANNER, flush: false } } })
        const [header, banner, content] = element.children

        expect(header.dataset.component).toBe('layout--section-header')
        expect(banner.dataset.component).toBe('ui--banner')
        expect(banner.dataset.flush).toBe('true')
        expect([...content.classList]).toEqual(expect.arrayContaining(CONTENT_HOLDER))
      })

      test('the header\'s title is the section\'s only h1', async () => {
        const { element } = await mount(SectionComponent, { surface: 'manager', slots: { ...SLOTS, banner: BANNER } })

        expect([...element.querySelectorAll('h1')].map(heading => heading.textContent)).toEqual(['Downloads'])
      })
    })

    test.each([
      ['by default', {}],
      ['in the popup', { surface: 'popup' }],
      ['in the Manager', { surface: 'manager' }]
    ])('refuses a pinned block %s', (_, args) => {
      const error = errorFrom(() => SectionComponent.render({ ...args, slots: { ...SLOTS, pinned: PINNED } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-layout--section')
    })

    test.each([
      ['a missing header', 'header'],
      ['missing content', 'default']
    ])('refuses %s', (_, slot) => {
      const { [slot]: _missing, ...slots } = SLOTS
      const error = errorFrom(() => SectionComponent.render({ slots }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-layout--section')
    })

    test('refuses a surface it does not have', () => {
      const error = errorFrom(() => SectionComponent.render({ surface: 'widget', slots: SLOTS }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-layout--section')
    })

    test('refuses a header its SectionHeader refuses', () => {
      const error = errorFrom(() => SectionComponent.render({ slots: { ...SLOTS, header: { slots: {} } } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-layout--section-header')
    })
  })
})
