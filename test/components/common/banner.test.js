/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { BannerController } from '../../../src/components/common/banner_controller.js'
import { BaseComponent, html } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import { restorePopoverMethods, stubPopoverMethods } from '../../support/popover.js'
import * as Components from '../../../src/components/index.js'

const HEADING = 'Not connected to the reMarkable cloud'
const DESCRIPTION = 'Check your internet connection, then select Connect to try again.'
const NOTICE = { slots: { heading: HEADING } }
const DISMISSIBLE = { variant: 'attention', values: { dismissLabel: 'Dismiss' }, slots: { heading: HEADING } }
const PAIR_AGAIN = { slots: { default: 'Pair again' } }

const BASE_LOOK = ['tw:flex', 'tw:items-start', 'tw:gap-3', 'tw:py-4', 'tw:text-ink', 'tw:font-ui', 'tw:border']
const VARIANT_LOOK = {
  default: ['tw:bg-surface', 'tw:border-edge'],
  success: ['tw:bg-success-tint', 'tw:border-success', 'tw:*:data-[component=common--icon]:text-success'],
  attention: ['tw:bg-attention-tint', 'tw:border-attention', 'tw:*:data-[component=common--icon]:text-attention'],
  danger: ['tw:bg-danger-tint', 'tw:border-danger', 'tw:*:data-[component=common--icon]:text-danger']
}
const FLUSH_LOOK = ['tw:px-8', 'tw:data-[flush=true]:border-t-0', 'tw:data-[flush=true]:border-x-0']

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const iconOf = element => element.querySelector(':scope > [data-controller="yo-common--icon"]')
const iconNameOf = element => iconOf(element).getAttribute('data-yo-common--icon-name-value')
const headingOf = element => document.getElementById(element.getAttribute('aria-labelledby'))
const actionOf = element => element.querySelector('[data-controller="yo-common--button"]')
const dismissButtonOf = element => element.querySelector('[data-controller="yo-common--icon-button"]')

// A view with a dismissible banner, as the Documents page will have: it hears the banner's dismiss and its action.
const heard = []
class Notices extends BaseComponent {
  static {
    this.identifier = 'yo-test--notices'
  }

  static template () {
    return html`${BannerController.render({
      ...DISMISSIBLE,
      slots: {
        ...DISMISSIBLE.slots,
        primaryAction: { ...PAIR_AGAIN, actions: { press: this.boundMethodToChildComponent('pairAgain') } }
      },
      actions: { dismiss: this.boundMethodToChildComponent('hideBanner') }
    })}`
  }

  pairAgain () {
    heard.push('pair again')
  }

  hideBanner (event) {
    heard.push({ dismissed: event.detail })
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountNotices = async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(Notices.identifier, Notices)
  render(Notices.render(), container)
  await application.start()
  return container.querySelector('[data-controller="yo-common--banner"]')
}
// the dismiss button's tooltip opens a popover on focus
beforeEach(stubPopoverMethods)
afterEach(restorePopoverMethods)
afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  heard.length = 0
})

describe('Banner', () => {
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('renders a boxed section in the default variant, named by an h2 holding the heading', async () => {
      const { element } = await mount(BannerController, NOTICE)

      expect(element.localName).toBe('section')
      expect(element.dataset.variant).toBe('default')
      expect(element.dataset.flush).toBe('false')
      expect([...element.classList]).toEqual(expect.arrayContaining([...BASE_LOOK, ...VARIANT_LOOK.default, 'tw:px-4']))
      expect(element.getAttribute('aria-labelledby')).toBe(`${element.id}-heading`)
      expect(headingOf(element).localName).toBe('h2')
      expect(headingOf(element).textContent).toBe(HEADING)
      expect(element.contains(headingOf(element))).toBe(true)
    })

    test('names the heading from the caller\'s id', async () => {
      const { element } = await mount(BannerController, { ...NOTICE, id: 'not-connected' })

      expect(element.getAttribute('aria-labelledby')).toBe('not-connected-heading')
      expect(headingOf(element).id).toBe('not-connected-heading')
    })

    test('renders the variant\'s info icon as its first child, hidden from screen readers and lowered to the heading', async () => {
      const { element } = await mount(BannerController, NOTICE)

      expect(element.firstElementChild).toBe(iconOf(element))
      expect(iconNameOf(element)).toBe('info')
      expect(iconOf(element).classList).toContain('tw:mt-0.5')
      expect(iconOf(element).getAttribute('aria-hidden')).toBe('true')
    })

    test.each([
      ['success', 'check'],
      ['attention', 'alert'],
      ['danger', 'no-access']
    ])('the %s variant adds its fill, border and icon colour, and renders the %s icon', async (variant, icon) => {
      const { element } = await mount(BannerController, { ...NOTICE, variant })

      expect(element.dataset.variant).toBe(variant)
      expect([...element.classList]).toEqual(expect.arrayContaining(VARIANT_LOOK[variant]))
      Object.keys(VARIANT_LOOK).filter(other => other !== variant)
        .forEach(other => VARIANT_LOOK[other].forEach(name => expect(element.classList).not.toContain(name)))
      expect(iconNameOf(element)).toBe(icon)
    })

    test.each(['h3', 'h4', 'h5', 'h6'])('headingTag %s renders the heading at that level', async (headingTag) => {
      const { element } = await mount(BannerController, { ...NOTICE, values: { headingTag } })

      expect(headingOf(element).localName).toBe(headingTag)
    })

    test('a leading visual replaces the variant\'s icon, lowered the same, and the variant still colours it', async () => {
      const { element } = await mount(BannerController, {
        variant: 'attention', slots: { heading: HEADING, leadingVisual: { values: { name: 'cloud-off' } } }
      })

      expect(element.querySelectorAll(':scope > [data-controller="yo-common--icon"]')).toHaveLength(1)
      expect(iconNameOf(element)).toBe('cloud-off')
      expect(iconOf(element).classList).toContain('tw:mt-0.5')
      expect(element.classList).toContain('tw:*:data-[component=common--icon]:text-attention')
    })

    test('flush writes data-flush and swaps the boxed padding for the strip\'s, with only the bottom line', async () => {
      const { element } = await mount(BannerController, { ...NOTICE, flush: true })

      expect(element.dataset.flush).toBe('true')
      expect([...element.classList]).toEqual(expect.arrayContaining(FLUSH_LOOK))
      expect(element.classList).not.toContain('tw:px-4')
    })

    test('without announce, has no role', async () => {
      const { element } = await mount(BannerController, { ...NOTICE, variant: 'danger' })

      expect(element.hasAttribute('role')).toBe(false)
    })

    test('announced, a danger banner is an alert', async () => {
      const { element } = await mount(BannerController, { ...NOTICE, variant: 'danger', values: { announce: true } })

      expect(element.getAttribute('role')).toBe('alert')
    })

    test.each(['default', 'success', 'attention'])('announced, a %s banner is a status', async (variant) => {
      const { element } = await mount(BannerController, { ...NOTICE, variant, values: { announce: true } })

      expect(element.getAttribute('role')).toBe('status')
    })

    test('renders neither description, action nor dismiss button unless given', async () => {
      const { element } = await mount(BannerController, NOTICE)

      expect(element.querySelector('p')).toBeNull()
      expect(actionOf(element)).toBeNull()
      expect(dismissButtonOf(element)).toBeNull()
    })

    test('renders the description under the heading, as a muted paragraph', async () => {
      const { element } = await mount(BannerController, { slots: { heading: HEADING, description: DESCRIPTION } })
      const description = element.querySelector('p')

      expect(description.textContent).toBe(DESCRIPTION)
      expect(description.previousElementSibling).toBe(headingOf(element))
      expect(description.classList).toContain('tw:text-ink-muted')
    })

    test('renders the primary action as a small Button, whatever size the caller passed', async () => {
      const { element } = await mount(BannerController, {
        slots: { heading: HEADING, primaryAction: { ...PAIR_AGAIN, variant: 'primary', size: 'large' } }
      })

      expect(actionOf(element).textContent).toContain('Pair again')
      expect(actionOf(element).dataset.size).toBe('small')
      expect(actionOf(element).dataset.variant).toBe('primary')
    })

    test('pressing the primary action runs the caller\'s method, and never dismisses', async () => {
      const element = await mountNotices()

      actionOf(element).click()

      expect(heard).toEqual(['pair again'])
    })

    test('dismissLabel renders an invisible small IconButton with the x icon, named by those words', async () => {
      const { element } = await mount(BannerController, DISMISSIBLE)
      const button = dismissButtonOf(element)

      expect(element.lastElementChild).toBe(button)
      expect(button.dataset.variant).toBe('invisible')
      expect(button.dataset.size).toBe('small')
      expect(button.querySelector('[data-controller="yo-common--icon"]').getAttribute('data-yo-common--icon-name-value')).toBe('x')
      expect(document.getElementById(button.getAttribute('aria-labelledby')).textContent).toBe('Dismiss')
    })

    test('a danger banner with an action and dismissLabel is refused', () => {
      const error = errorFrom(() => BannerController.render({
        variant: 'danger', values: { dismissLabel: 'Dismiss' }, slots: { heading: HEADING, primaryAction: PAIR_AGAIN }
      }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--banner')
    })

    test.each([
      ['danger with dismissLabel and no action', { variant: 'danger', values: { dismissLabel: 'Dismiss' } }],
      ['attention with an action and dismissLabel', { variant: 'attention', values: { dismissLabel: 'Dismiss' }, primaryAction: true }]
    ])('accepts %s', (_, { primaryAction, ...args }) => {
      const slots = { heading: HEADING, ...(primaryAction ? { primaryAction: PAIR_AGAIN } : {}) }

      expect(() => BannerController.render({ ...args, slots })).not.toThrow()
    })

    // built in the test: components render only once registered
    test.each([
      ['no heading', () => ({ slots: { description: DESCRIPTION } })],
      ['a heading tag outside h2–h6', () => ({ ...NOTICE, values: { headingTag: 'h1' } })],
      ['a variant outside the set', () => ({ ...NOTICE, variant: 'upsell' })],
      ['a tag other than section', () => ({ ...NOTICE, tag: 'div' })],
      ['a leading visual outside the icon set', () => ({ slots: { heading: HEADING, leadingVisual: { values: { name: 'rocket' } } } })]
    ])('refuses %s', (_, argsFor) => {
      const args = argsFor()
      const error = errorFrom(() => BannerController.render(args))

      expect(error).toBeInstanceOf(ArgumentError)
    })

    test('names itself in the errors of its own options', () => {
      const error = errorFrom(() => BannerController.render({ ...NOTICE, values: { headingTag: 'div' } }))

      expect(error.component).toBe('yo-common--banner')
    })
  })

  describe('#requestDismiss', () => {
    test('pressing the dismiss button runs the caller\'s method once, and the banner stays until the view re-renders', async () => {
      const element = await mountNotices()

      dismissButtonOf(element).click()

      expect(heard).toEqual([{ dismissed: { hadFocus: false } }])
      expect(element.isConnected).toBe(true)
    })

    test('tells the caller when the dismiss button had focus', async () => {
      const element = await mountNotices()
      const button = dismissButtonOf(element)

      button.focus()
      button.click()

      expect(heard).toEqual([{ dismissed: { hadFocus: true } }])
    })
  })
})
