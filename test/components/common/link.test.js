/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { LinkController } from '../../../src/components/common/link_controller.js'
import { BaseComponent } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import * as Components from '../../../src/components/index.js'

const HREF = { attributes: { href: '#configurations' } }
const TEXT = { default: 'Change it in Configurations' }
const BASE_LOOK = ['tw:cursor-pointer', 'tw:decoration-1', 'tw:underline-offset-3', 'tw:hover:decoration-2',
  'tw:focus-visible:outline-2', 'tw:focus-visible:outline-offset-2', 'tw:focus-visible:outline-ink']
const VARIANT_LOOKS = {
  default: ['tw:text-ink', 'tw:underline'],
  muted: ['tw:text-ink-muted', 'tw:underline', 'tw:decoration-line', 'tw:hover:text-ink', 'tw:hover:decoration-current'],
  action: ['tw:inline-flex', 'tw:items-center', 'tw:gap-1', 'tw:text-ink', 'tw:font-ui', 'tw:font-semibold', 'tw:no-underline', 'tw:hover:underline'],
  danger: ['tw:text-danger', 'tw:underline']
}
const EXTERNAL = { external: true, externalHint: '(opens in a new tab)' }

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const hintOf = element => element.querySelector('.tw\\:sr-only')
const iconsOf = element => [...element.querySelectorAll('svg')]

// A view that handles the click itself, as the popup will to switch views.
const followed = []
class Notice extends BaseComponent {
  static {
    this.identifier = 'yo-test--notice'
  }

  static template () {
    return LinkController.render({ ...HREF, slots: TEXT, actions: { follow: this.boundMethodToChildComponent('openConfigurations') } })
  }

  openConfigurations (event) {
    event.preventDefault()
    followed.push(event.currentTarget.getAttribute('href'))
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountNotice = async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(Notice.identifier, Notice)
  render(Notice.render(), container)
  await application.start()
  return container.querySelector('a')
}
afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  followed.length = 0
})

describe('Link', () => {
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('renders an underlined <a href> in ink with its text', async () => {
      const { element } = await mount(LinkController, { ...HREF, slots: TEXT })

      expect(element.localName).toBe('a')
      expect(element.getAttribute('href')).toBe('#configurations')
      expect(element.textContent.trim()).toBe('Change it in Configurations')
      expect(element.dataset.variant).toBe('default')
      expect([...element.classList]).toEqual(expect.arrayContaining([...BASE_LOOK, ...VARIANT_LOOKS.default]))
      expect(element.hasAttribute('target')).toBe(false)
      expect(element.hasAttribute('rel')).toBe(false)
      expect(hintOf(element)).toBeNull()
    })

    test.each(Object.keys(VARIANT_LOOKS))('variant %s adds only its own colour and underline classes', async (variant) => {
      const { element } = await mount(LinkController, { ...HREF, variant, slots: TEXT })
      const others = Object.entries(VARIANT_LOOKS)
        .filter(([name]) => name !== variant)
        .flatMap(([, classes]) => classes)
        .filter(name => !VARIANT_LOOKS[variant].includes(name))

      expect(element.dataset.variant).toBe(variant)
      expect([...element.classList]).toEqual(expect.arrayContaining([...BASE_LOOK, ...VARIANT_LOOKS[variant]]))
      expect([...element.classList]).toEqual(expect.not.arrayContaining(others))
    })

    test('action uses the interface font, no underline at rest, and underlines on hover', async () => {
      const { element } = await mount(LinkController, { ...HREF, variant: 'action', slots: TEXT })

      expect(element.classList).toContain('tw:font-ui')
      expect(element.classList).toContain('tw:no-underline')
      expect(element.classList).toContain('tw:hover:underline')
      expect(element.classList).not.toContain('tw:underline')
    })

    test('external opens in a new tab and adds the caller\'s hint for screen readers, after a space', async () => {
      const { element } = await mount(LinkController, {
        attributes: { href: 'https://my.remarkable.com' },
        values: EXTERNAL,
        slots: { default: 'my.remarkable.com' }
      })

      expect(element.getAttribute('target')).toBe('_blank')
      expect(element.getAttribute('rel')).toBe('noopener noreferrer')
      expect(hintOf(element).textContent).toBe(' (opens in a new tab)')
      expect(element.textContent.replace(/\s+/g, ' ').trim()).toBe('my.remarkable.com (opens in a new tab)')
    })

    test('an action link renders its leading and trailing icons, hidden from screen readers', async () => {
      const { element } = await mount(LinkController, {
        ...HREF,
        variant: 'action',
        slots: { default: 'All downloads', leadingVisual: { values: { name: 'chevron-left' } }, trailingVisual: { values: { name: 'external' } } }
      })
      const [leading, trailing] = iconsOf(element)

      expect(element.firstElementChild).toBe(leading)
      expect(element.lastElementChild).toBe(trailing)
      expect(leading.dataset.controller).toBe('yo-common--icon')
      expect(leading.getAttribute('aria-hidden')).toBe('true')
      expect(trailing.getAttribute('aria-hidden')).toBe('true')
    })

    test('urlTooltip adds a tooltip with its address, which describes the link', async () => {
      const { element } = await mount(LinkController, {
        id: 'original',
        attributes: { href: 'https://arxiv.org/abs/1706.03762' },
        values: { urlTooltip: true },
        slots: { default: 'the original link' }
      })
      const tooltip = element.querySelector('[data-controller="yo-common--tooltip"]')
      const bubble = tooltip.querySelector('[role="tooltip"]')

      expect(tooltip.id).toBe('original-url')
      expect(tooltip.dataset['yoCommon-TooltipDelayValue']).toBe('medium')
      expect(bubble.textContent).toBe('https://arxiv.org/abs/1706.03762')
      expect(element.getAttribute('aria-describedby')).toBe(bubble.id)
    })

    test('without urlTooltip, it has no tooltip and describes nothing', async () => {
      const { element } = await mount(LinkController, { ...HREF, slots: TEXT })

      expect(element.querySelector('[role="tooltip"]')).toBeNull()
      expect(element.hasAttribute('aria-describedby')).toBe(false)
    })

    test('without an href, it is refused', () => {
      const error = errorFrom(() => LinkController.render({ slots: TEXT }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--link')
    })

    test('external without a hint, it is refused', () => {
      const error = errorFrom(() => LinkController.render({ ...HREF, values: { external: true }, slots: TEXT }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--link')
    })

    test.each(['default', 'muted', 'danger'])('a %s link with an icon is refused', (variant) => {
      const error = errorFrom(() => LinkController.render({ ...HREF, variant, slots: { ...TEXT, trailingVisual: { values: { name: 'arrow-right' } } } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--link')
    })

    test('an unknown icon name is refused', () => {
      expect(() => LinkController.render({ ...HREF, variant: 'action', slots: { ...TEXT, leadingVisual: { values: { name: 'unknown' } } } }))
        .toThrow(ArgumentError)
    })

    test('without text, it is refused', () => {
      expect(() => LinkController.render(HREF)).toThrow(ArgumentError)
    })

    test('renders only as a link', () => {
      expect(() => LinkController.render({ ...HREF, tag: 'button', slots: TEXT })).toThrow(ArgumentError)
    })
  })

  describe('#follow', () => {
    test('a click runs the caller\'s method, with the link\'s href', async () => {
      const element = await mountNotice()

      element.click()

      expect(followed).toEqual(['#configurations'])
    })
  })
})
