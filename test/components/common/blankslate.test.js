/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { BlankslateController } from '../../../src/components/common/blankslate_controller.js'
import { BaseComponent, html } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import * as Components from '../../../src/components/index.js'

const HEADING = 'No downloads yet'
const DESCRIPTION = 'Documents you send to your reMarkable show up here, with their progress.'

const BASE = ['tw:flex', 'tw:flex-col', 'tw:items-center', 'tw:text-center', 'tw:gap-3', 'tw:mx-auto']
const SIZES = {
  narrow: ['tw:max-w-[360px]', 'tw:px-6', 'tw:py-8'],
  normal: ['tw:px-8', 'tw:py-12'],
  spacious: ['tw:px-8', 'tw:py-20']
}
const HEADING_SIZES = { narrow: 'xsmall', normal: 'small', spacious: 'medium' }
const TEXT_SIZES = { narrow: 'small', normal: 'medium', spacious: 'medium' }
const BORDER = ['tw:border', 'tw:border-dashed', 'tw:border-ink-muted']

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const componentsIn = (element, name) => [...element.querySelectorAll(`[data-component="common--${name}"]`)]

// A view with an empty list, as the popup's views will have.
const pressed = []
class Downloads extends BaseComponent {
  static {
    this.identifier = 'yo-test--downloads'
  }

  static template () {
    return html`${BlankslateController.render({
      slots: {
        heading: HEADING,
        primaryAction: { slots: { default: 'New download' }, actions: { press: this.boundMethodToChildComponent('newDownload') } },
        secondaryAction: { slots: { default: 'Clear search' }, actions: { press: this.boundMethodToChildComponent('clearSearch') } }
      }
    })}`
  }

  newDownload () {
    pressed.push('newDownload')
  }

  clearSearch () {
    pressed.push('clearSearch')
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
  return componentsIn(container, 'button')
}
afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  pressed.length = 0
})

describe('Blankslate', () => {
  describe('.render', () => {
    test('renders a div with the default look and an h2 Heading, and nothing else when only the heading is given', async () => {
      const { element } = await mount(BlankslateController, { slots: { heading: HEADING } })
      const heading = element.firstElementChild

      expect(element.localName).toBe('div')
      expect([...element.classList]).toEqual(expect.arrayContaining([...BASE, ...SIZES.normal, 'tw:text-ink-muted']))
      expect({ ...element.dataset }).toEqual(expect.objectContaining({ size: 'normal', variant: 'default', border: 'false' }))
      expect(element.children).toHaveLength(1)
      expect(heading.localName).toBe('h2')
      expect(heading.dataset.component).toBe('common--heading')
      expect(heading.dataset.size).toBe('small')
      expect(heading.textContent).toBe(HEADING)
    })

    test('headingTag sets the heading level', async () => {
      const { element } = await mount(BlankslateController, { values: { headingTag: 'h3' }, slots: { heading: HEADING } })

      expect(componentsIn(element, 'heading')[0].localName).toBe('h3')
    })

    test.each(Object.keys(SIZES))('the %s size gives its container classes, Heading size and Text size', async (size) => {
      const { element } = await mount(BlankslateController, { size, slots: { heading: HEADING, description: DESCRIPTION } })
      const [description] = componentsIn(element, 'text')
      const others = Object.entries(SIZES).filter(([other]) => other !== size).flatMap(([, classes]) => classes)
        .filter(name => !SIZES[size].includes(name))

      expect(element.dataset.size).toBe(size)
      expect([...element.classList]).toEqual(expect.arrayContaining(SIZES[size]))
      others.forEach(name => expect(element.classList).not.toContain(name))
      expect(componentsIn(element, 'heading')[0].dataset.size).toBe(HEADING_SIZES[size])
      expect(description.dataset.size).toBe(TEXT_SIZES[size])
    })

    test('the description is a muted paragraph, at most 380px wide, after the heading', async () => {
      const { element } = await mount(BlankslateController, { slots: { heading: HEADING, description: DESCRIPTION } })
      const [heading, description] = element.children

      expect(heading.localName).toBe('h2')
      expect(description.localName).toBe('p')
      expect(description.dataset.component).toBe('common--text')
      expect(description.dataset.tone).toBe('muted')
      expect(description.classList).toContain('tw:max-w-[380px]')
      expect(description.textContent).toBe(DESCRIPTION)
    })

    test('the visual is a decorative Icon, 40px with the lighter stroke, in a holder before the heading', async () => {
      const { element } = await mount(BlankslateController, { slots: { visual: { values: { name: 'download-tray' } }, heading: HEADING } })
      const [holder, heading] = element.children
      const icon = holder.firstElementChild

      expect(holder.localName).toBe('span')
      expect(heading.localName).toBe('h2')
      expect(icon.dataset.component).toBe('common--icon')
      expect(icon.getAttribute('aria-hidden')).toBe('true')
      expect([...icon.classList]).toEqual(expect.arrayContaining(['tw:size-10', 'tw:[stroke-width:1.25]']))
      expect(icon.classList).not.toContain('tw:size-4')
      expect(icon.classList).not.toContain('tw:[stroke-width:1.5]')
    })

    test('replaces a size passed in the visual slot, so the icon has one size', async () => {
      const { element } = await mount(BlankslateController, { slots: { visual: { size: 'small', values: { name: 'search' } }, heading: HEADING } })
      const icon = element.firstElementChild.firstElementChild

      expect(icon.dataset.size).toBe('medium')
      expect([...icon.classList]).toEqual(expect.arrayContaining(['tw:size-10', 'tw:[stroke-width:1.25]']))
      expect(icon.classList).not.toContain('tw:size-3')
      expect(icon.classList).not.toContain('tw:[stroke-width:1.75]')
    })

    test('the visual\'s holder sets no colour of its own: it inherits the blank slate\'s', async () => {
      const { element } = await mount(BlankslateController, { slots: { visual: { values: { name: 'search' } }, heading: HEADING } })
      const holder = element.firstElementChild

      expect(element.classList).toContain('tw:text-ink-muted')
      expect([...holder.classList].filter(name => name.startsWith('tw:text-'))).toEqual([])
    })

    test('the danger variant writes data-variant and turns the colour red', async () => {
      const { element } = await mount(BlankslateController, { variant: 'danger', slots: { visual: { values: { name: 'cloud-off' } }, heading: HEADING } })

      expect(element.dataset.variant).toBe('danger')
      expect(element.classList).toContain('tw:text-danger')
      expect(element.classList).not.toContain('tw:text-ink-muted')
    })

    test('border writes data-border and adds the dashed border', async () => {
      const { element } = await mount(BlankslateController, { border: true, slots: { heading: HEADING } })

      expect(element.dataset.border).toBe('true')
      expect([...element.classList]).toEqual(expect.arrayContaining(BORDER))
    })

    test('without border, there is none', async () => {
      const { element } = await mount(BlankslateController, { slots: { heading: HEADING } })

      BORDER.forEach(name => expect(element.classList).not.toContain(name))
    })

    test('renders the primary action as a small primary Button and the secondary as a small default one, in that order', async () => {
      const { element } = await mount(BlankslateController, {
        slots: { heading: HEADING, primaryAction: 'New download', secondaryAction: 'Clear search' }
      })
      const [primary, secondary] = componentsIn(element, 'button')

      expect(element.lastElementChild.contains(primary)).toBe(true)
      expect(primary.textContent.trim()).toBe('New download')
      expect({ ...primary.dataset }).toEqual(expect.objectContaining({ variant: 'primary', size: 'small' }))
      expect(secondary.textContent.trim()).toBe('Clear search')
      expect({ ...secondary.dataset }).toEqual(expect.objectContaining({ variant: 'default', size: 'small' }))
    })

    test('a secondary action alone is a small default Button', async () => {
      const { element } = await mount(BlankslateController, { slots: { heading: HEADING, secondaryAction: 'Clear search' } })
      const buttons = componentsIn(element, 'button')

      expect(buttons).toHaveLength(1)
      expect(buttons[0].dataset.variant).toBe('default')
    })

    test('replaces a variant or size passed in an action slot', async () => {
      const { element } = await mount(BlankslateController, {
        slots: {
          heading: HEADING,
          primaryAction: { variant: 'danger', size: 'large', slots: { default: 'Try again' } },
          secondaryAction: { variant: 'invisible', size: 'medium', slots: { default: 'Open the help' } }
        }
      })
      const [primary, secondary] = componentsIn(element, 'button')

      expect({ ...primary.dataset }).toEqual(expect.objectContaining({ variant: 'primary', size: 'small' }))
      expect({ ...secondary.dataset }).toEqual(expect.objectContaining({ variant: 'default', size: 'small' }))
    })

    test('an action may be a link', async () => {
      const { element } = await mount(BlankslateController, {
        slots: { heading: HEADING, primaryAction: { tag: 'a', attributes: { href: '#sites' }, slots: { default: 'Add a site' } } }
      })

      expect(componentsIn(element, 'button')[0].localName).toBe('a')
    })

    test.each([
      ['a missing heading', { slots: {} }],
      ['a heading level outside h2–h4', { values: { headingTag: 'h1' }, slots: { heading: HEADING } }],
      ['a tag other than div', { tag: 'section', slots: { heading: HEADING } }]
    ])('refuses %s', (_, args) => {
      const error = errorFrom(() => BlankslateController.render(args))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--blankslate')
    })

    test.each([
      ['a visual that is not an Icon', { visual: { slots: { default: 'Search' } }, heading: HEADING }],
      ['a visual naming an icon outside the set', { visual: { values: { name: 'rocket' } }, heading: HEADING }]
    ])('refuses %s, through Icon', (_, slots) => {
      const error = errorFrom(() => BlankslateController.render({ slots }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--icon')
    })

    test('the primary action\'s press reaches the caller\'s method', async () => {
      const [primary] = await mountDownloads()

      primary.click()

      expect(pressed).toEqual(['newDownload'])
    })

    test('the secondary action\'s press reaches the caller\'s method', async () => {
      const [, secondary] = await mountDownloads()

      secondary.click()

      expect(pressed).toEqual(['clearSearch'])
    })
  })
})
