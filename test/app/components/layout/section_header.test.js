/**
 * @jest-environment jsdom
 */
import { SectionHeaderComponent } from '../../../../src/app/components/layout/section_header_component.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { mount } from '../../../support/components.js'

const SIZE_CLASSES = {
  small: ['tw:min-h-14', 'tw:px-8', 'tw:py-2', 'tw:items-center', 'tw:border-b', 'tw:border-line'],
  large: ['tw:min-h-20', 'tw:pb-3', 'tw:items-end', 'tw:border-b-2', 'tw:border-edge']
}
const MENU = { slots: { groups: [{ slots: { items: [{ slots: { default: 'Remove read notices…' } }] } }] } }

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const componentsIn = (element, name) => [...element.querySelectorAll(`[data-controller="yo-ui--${name}"]`)]
const iconNameOf = button => button.querySelector('[data-controller="yo-ui--icon"]').getAttribute('data-yo-ui--icon-name-value')
const tooltipOf = button => button.querySelector('[role="tooltip"]')

describe('SectionHeader', () => {
  describe('.render', () => {
    test('renders a div with the title as an h1, small by default', async () => {
      const { element } = await mount(SectionHeaderComponent, { slots: { title: 'Downloads' } })
      const headings = element.querySelectorAll('h1')

      expect(element.localName).toBe('div')
      expect(element.getAttribute('role')).toBeNull()
      expect(element.dataset.size).toBe('small')
      expect([...element.classList]).toEqual(expect.arrayContaining(SIZE_CLASSES.small))
      expect(headings).toHaveLength(1)
      expect(headings[0].textContent).toBe('Downloads')
      expect({ ...headings[0].firstElementChild.dataset }).toEqual(expect.objectContaining({ component: 'ui--text', font: 'ui', size: 'medium', weight: 'semibold' }))
    })

    test('the large size renders the title as a large Heading h1', async () => {
      const { element } = await mount(SectionHeaderComponent, { size: 'large', slots: { title: 'Downloads' } })
      const [heading] = element.querySelectorAll('h1')

      expect(element.dataset.size).toBe('large')
      expect([...element.classList]).toEqual(expect.arrayContaining(SIZE_CLASSES.large))
      SIZE_CLASSES.small.forEach(name => expect(element.classList).not.toContain(name))
      expect(element.querySelectorAll('h1')).toHaveLength(1)
      expect(heading.dataset.controller).toBe('yo-ui--heading')
      expect(heading.dataset.size).toBe('large')
      expect(heading.textContent).toBe('Downloads')
    })

    test.each(['small', 'large'])('the %s title has the id <id>-title and tabindex -1, so a view can move focus to it', async (size) => {
      const { element } = await mount(SectionHeaderComponent, { id: 'notices-header', size, slots: { title: 'Notices' } })
      const heading = element.querySelector('h1')

      expect(heading.id).toBe('notices-header-title')
      expect(heading.getAttribute('tabindex')).toBe('-1')
    })

    test('back renders an invisible small IconButton with a chevron before the title', async () => {
      const { element } = await mount(SectionHeaderComponent, {
        slots: { title: 'Details and log', back: { values: { label: 'Back to downloads' } } }
      })
      const [back] = componentsIn(element, 'icon-button')

      expect(element.firstElementChild).toBe(back)
      expect(back.nextElementSibling.localName).toBe('h1')
      expect(back.dataset.variant).toBe('invisible')
      expect(back.dataset.size).toBe('small')
      expect(back.classList).toContain('tw:-ml-2')
      expect(iconNameOf(back)).toBe('chevron-left')
      expect(tooltipOf(back).textContent).toBe('Back to downloads')
    })

    test('buttons render small Buttons in order after the title, in the caller\'s variant', async () => {
      const { element } = await mount(SectionHeaderComponent, {
        slots: {
          title: 'Configurations',
          buttons: [
            { variant: 'invisible', slots: { default: 'Select' } },
            { slots: { default: 'Add a site', leadingVisual: { values: { name: 'plus' } } } }
          ]
        }
      })
      const buttons = componentsIn(element, 'button')
      const title = element.querySelector('h1')

      expect(buttons.map(button => button.textContent.trim())).toEqual(['Select', 'Add a site'])
      expect(buttons.map(button => button.dataset.size)).toEqual(['small', 'small'])
      expect(buttons.map(button => button.dataset.variant)).toEqual(['invisible', 'default'])
      buttons.forEach(button => expect(title.compareDocumentPosition(button) & window.Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy())
    })

    test('menu renders a Menu at the end with an invisible small ⋯ trigger named by menuLabel', async () => {
      const { element } = await mount(SectionHeaderComponent, {
        values: { menuLabel: 'More' },
        slots: { title: 'Notices', buttons: [{ variant: 'invisible', slots: { default: 'Select' } }], menu: MENU }
      })
      const [menu] = componentsIn(element, 'menu')
      const [trigger] = componentsIn(menu, 'icon-button')
      const [select] = componentsIn(element, 'button')

      expect(menu.getAttribute('data-yo-ui--menu-align-value')).toBe('end')
      expect(select.compareDocumentPosition(menu) & window.Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(trigger.dataset.variant).toBe('invisible')
      expect(trigger.dataset.size).toBe('small')
      expect(iconNameOf(trigger)).toBe('more')
      expect(tooltipOf(trigger).textContent).toBe('More')
      expect(menu.querySelector('[role="menuitem"]').textContent.trim()).toBe('Remove read notices…')
    })
  })

  describe('constructor', () => {
    test('without a title, raises an ArgumentError', () => {
      expect(errorFrom(() => SectionHeaderComponent.render({ slots: { buttons: [{ slots: { default: 'Select' } }] } }))).toBeInstanceOf(ArgumentError)
    })

    test('with a menu but no menuLabel, raises an ArgumentError naming the header', () => {
      const error = errorFrom(() => SectionHeaderComponent.render({ slots: { title: 'Notices', menu: MENU } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-layout--section-header')
    })
  })
})
