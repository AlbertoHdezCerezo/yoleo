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
const SECTION = html`<div class="section-fixture"><h1>Downloads</h1></div>`
const FOOTER = { values: { version: '0.1.0' }, slots: { default: 'Not an official reMarkable product' } }
const SLOTS = { rail: RAIL, default: SECTION, footer: FOOTER }

// The anchor a Dialog opens centred over, scoped to this frame.
const FRAME = ['tw:h-full', 'tw:flex', 'tw:flex-col', 'tw:bg-page', 'tw:text-ink', 'tw:font-ui',
  'tw:[anchor-name:--yo-dialog-container]', 'tw:[anchor-scope:--yo-dialog-container]']
const ROW = ['tw:flex-1', 'tw:flex', 'tw:min-h-0']
const MAIN = ['tw:flex-1', 'tw:flex', 'tw:flex-col', 'tw:min-w-0']

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const componentOf = (element, name) => element.querySelector(`[data-component="${name}"]`)
const mainOf = element => element.querySelector('main')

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

    test('main holds the section, as a column', async () => {
      const { element } = await mount(PanelFrameComponent, { slots: SLOTS })
      const main = mainOf(element)

      expect([...main.classList]).toEqual(expect.arrayContaining(MAIN))
      expect(main.children).toHaveLength(1)
      expect(main.firstElementChild.classList.contains('section-fixture')).toBe(true)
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

    test.each([
      ['a missing rail', 'rail'],
      ['a missing section', 'default'],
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
  })
})
