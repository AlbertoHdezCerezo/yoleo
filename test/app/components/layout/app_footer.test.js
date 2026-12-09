/**
 * @jest-environment jsdom
 */
import { AppFooterComponent } from '../../../../src/app/components/layout/app_footer_component.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { mount } from '../../../support/components.js'

const DISCLAIMER = 'Not an official reMarkable product'
const VERSION = '0.1.0'

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

describe('AppFooter', () => {
  describe('.render', () => {
    test('renders a footer with the wordmark, the version and the disclaimer', async () => {
      const { element } = await mount(AppFooterComponent, { values: { version: VERSION }, slots: { default: DISCLAIMER } })
      const [wordmark, version, disclaimer] = element.children

      expect(element.localName).toBe('footer')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:h-9', 'tw:bg-ink', 'tw:text-on-ink']))
      expect(wordmark.textContent).toBe('YoLeo')
      expect(version.textContent).toBe(VERSION)
      expect(disclaimer.textContent).toBe(DISCLAIMER)
    })

    test('writes the wordmark in the strip’s colour, not the ink of plain text', async () => {
      const { element } = await mount(AppFooterComponent, { values: { version: VERSION }, slots: { default: DISCLAIMER } })
      const wordmark = element.firstElementChild

      expect([...wordmark.classList]).toEqual(expect.arrayContaining(['tw:font-content', 'tw:text-xs', 'tw:font-semibold']))
      expect(wordmark.classList).not.toContain('tw:text-ink')
    })

    test('is on the popup by default', async () => {
      const { element } = await mount(AppFooterComponent, { slots: { default: DISCLAIMER } })

      expect(element.dataset.surface).toBe('popup')
      expect(element.classList).toContain('tw:px-3')
    })

    test.each([
      ['popup', 'tw:px-3'],
      ['sidePanel', 'tw:px-3'],
      ['manager', 'tw:px-4']
    ])('on the %s, writes data-surface and pads its sides with %s', async (surface, padding) => {
      const { element } = await mount(AppFooterComponent, { surface, slots: { default: DISCLAIMER } })
      const paddings = [...element.classList].filter(className => className.startsWith('tw:px-'))

      expect(element.dataset.surface).toBe(surface)
      expect(paddings).toEqual([padding])
    })

    test.each([
      ['no disclaimer', { values: { version: VERSION } }],
      ['an unknown surface', { surface: 'widget', slots: { default: DISCLAIMER } }],
      ['tag div', { tag: 'div', slots: { default: DISCLAIMER } }]
    ])('refuses %s', (_, args) => {
      const error = errorFrom(() => AppFooterComponent.render(args))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-layout--app-footer')
    })
  })
})
