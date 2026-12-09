/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { SidePanelPinnedAreaComponent } from '../../../../src/app/components/layout/side_panel_pinned_area_component.js'
import { BaseComponent, html } from '../../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import { restorePopoverMethods, stubPopoverMethods } from '../../../support/popover.js'
import * as Components from '../../../../src/app/components/index.js'

const CONTENT = html`<p>Annual report 2025</p>`
const NOW = { slots: { eyebrow: 'Now', default: CONTENT } }
const CLOSE = { values: { label: 'Close details' } }
const SELECTED = { slots: { eyebrow: 'Selected', close: CLOSE, default: CONTENT } }

const LOOK = [
  'tw:shrink-0', 'tw:flex', 'tw:flex-col', 'tw:gap-4', 'tw:bg-surface', 'tw:border-b-2', 'tw:border-edge', 'tw:px-8', 'tw:py-6'
]

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const eyebrowOf = element => document.getElementById(element.getAttribute('aria-labelledby'))
const eyebrowRowOf = element => element.firstElementChild
const closeButtonOf = element => element.querySelector('[data-controller="yo-ui--icon-button"]')

// The Downloads view with a chosen download, as its ticket will have it: it hears Close.
const heard = []
class Downloads extends BaseComponent {
  static {
    this.identifier = 'yo-test--downloads'
  }

  static template () {
    return SidePanelPinnedAreaComponent.render({
      slots: {
        ...SELECTED.slots,
        close: { ...CLOSE, actions: { press: this.boundMethodToChildComponent('closeDetails') } }
      }
    })
  }

  closeDetails () {
    heard.push('close details')
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountDownloads = async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(Downloads.identifier, Downloads)
  render(Downloads.render(), container)
  await application.start()
  return container.querySelector('[data-controller="yo-layout--side-panel-pinned-area"]')
}

// Close's tooltip opens a popover on focus
beforeEach(stubPopoverMethods)
afterEach(restorePopoverMethods)
afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  heard.length = 0
})

describe('SidePanelPinnedArea', () => {
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('renders a raised section named by its eyebrow, with the content after the eyebrow\'s row', async () => {
      const { element } = await mount(SidePanelPinnedAreaComponent, NOW)

      expect(element.localName).toBe('section')
      expect([...element.classList]).toEqual(expect.arrayContaining(LOOK))
      expect(element.getAttribute('aria-labelledby')).toBe(`${element.id}-eyebrow`)
      expect(eyebrowOf(element).dataset.controller).toBe('yo-ui--eyebrow')
      expect(eyebrowOf(element).textContent).toBe('Now')
      expect(eyebrowRowOf(element).contains(eyebrowOf(element))).toBe(true)
      expect(eyebrowRowOf(element).nextElementSibling.innerHTML).toContain('<p>Annual report 2025</p>')
    })

    test('names the eyebrow from the caller\'s id', async () => {
      const { element } = await mount(SidePanelPinnedAreaComponent, { ...NOW, id: 'current-download' })

      expect(element.getAttribute('aria-labelledby')).toBe('current-download-eyebrow')
      expect(eyebrowOf(element).id).toBe('current-download-eyebrow')
    })

    test('keeps the eyebrow\'s row as high as the Close button, with or without it', async () => {
      const { element: withClose } = await mount(SidePanelPinnedAreaComponent, SELECTED)
      const { element: withoutClose } = await mount(SidePanelPinnedAreaComponent, NOW)

      expect(closeButtonOf(withClose).classList).toContain('tw:h-7.5')
      expect(eyebrowRowOf(withoutClose).classList).toContain('tw:min-h-7.5')
      expect(closeButtonOf(withoutClose)).toBeNull()
    })

    test('close renders an invisible small IconButton with the x icon at the end of the eyebrow\'s row', async () => {
      const { element } = await mount(SidePanelPinnedAreaComponent, SELECTED)
      const button = closeButtonOf(element)

      expect(eyebrowRowOf(element).lastElementChild).toBe(button)
      expect(button.dataset.variant).toBe('invisible')
      expect(button.dataset.size).toBe('small')
      expect(button.querySelector('[data-controller="yo-ui--icon"]').getAttribute('data-yo-ui--icon-name-value')).toBe('x')
      expect(document.getElementById(button.getAttribute('aria-labelledby')).textContent).toBe('Close details')
    })

    test('pressing Close runs the caller\'s method', async () => {
      const element = await mountDownloads()

      closeButtonOf(element).click()

      expect(heard).toEqual(['close details'])
    })

    // built in the test: components render only once registered
    test.each([
      ['no eyebrow', () => ({ slots: { default: CONTENT } })],
      ['no content', () => ({ slots: { eyebrow: 'Now' } })],
      ['a Close without a label', () => ({ slots: { ...NOW.slots, close: {} } })],
      ['a tag other than section', () => ({ ...NOW, tag: 'div' })]
    ])('refuses %s', (_, argsFor) => {
      const args = argsFor()
      const error = errorFrom(() => SidePanelPinnedAreaComponent.render(args))

      expect(error).toBeInstanceOf(ArgumentError)
    })
  })
})
