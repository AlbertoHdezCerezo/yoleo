/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { MenuItemController } from '../../../src/components/common/menu_item_controller.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import * as Components from '../../../src/components/index.js'

const SEND_AGAIN = { slots: { default: 'Send again' } }

const CHECK_LOOK = ['tw:invisible', 'tw:[[aria-checked=true]>&]:visible']
const CHECKBOX_LOOK = [
  'tw:[[aria-checked=true]>&]:bg-(image:--yo-check-image)',
  'tw:[[aria-checked=true]:not([aria-disabled=true])>&]:bg-ink',
  'tw:[[aria-checked=true][aria-disabled=true]>&]:bg-hint'
]

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const labelOf = element => document.getElementById(`${element.id}-label`)
const iconOf = element => element.querySelector(':scope > [data-controller="yo-common--icon"]')

describe('MenuItem', () => {
  beforeAll(() => register(new Application(), Components))

  describe('constructor', () => {
    test('an inactive item without a description says nothing about why, and raises an ArgumentError', () => {
      const error = errorFrom(() => MenuItemController.render({ inactive: true, ...SEND_AGAIN }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--menu-item')
    })

    test.each(['single', 'multiple'])('a %s choice with a leading visual raises an ArgumentError', (selection) => {
      const error = errorFrom(() => MenuItemController.render({
        values: { selection },
        slots: { default: 'Failed', leadingVisual: { values: { name: 'alert' } } }
      }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--menu-item')
    })
  })

  describe('.render', () => {
    test('renders a menuitem button out of the Tab order, with its label', async () => {
      const { element } = await mount(MenuItemController, SEND_AGAIN)

      expect(element.localName).toBe('button')
      expect(element.getAttribute('type')).toBe('button')
      expect(element.getAttribute('tabindex')).toBe('-1')
      expect(element.getAttribute('role')).toBe('menuitem')
      expect(element.hasAttribute('aria-checked')).toBe(false)
      expect(element.hasAttribute('aria-disabled')).toBe(false)
      expect(labelOf(element).textContent).toBe('Send again')
      expect(labelOf(element).classList).toContain('tw:truncate')
    })

    test('writes data-variant="default" data-inactive="false" and the default look', async () => {
      const { element } = await mount(MenuItemController, SEND_AGAIN)

      expect({ ...element.dataset }).toEqual(expect.objectContaining({ variant: 'default', inactive: 'false' }))
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:text-ink', 'tw:focus:bg-sunk', 'tw:not-focus:hover:bg-sunk']))
    })

    test('the danger variant writes data-variant="danger" and the danger look', async () => {
      const { element } = await mount(MenuItemController, { variant: 'danger', slots: { default: 'Remove from the list…' } })

      expect(element.dataset.variant).toBe('danger')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:text-danger', 'tw:focus:bg-danger-tint', 'tw:not-focus:hover:bg-danger-tint']))
      expect(element.classList).not.toContain('tw:text-ink')
    })

    test('inactive writes data-inactive="true", its look and aria-disabled, and stays focusable', async () => {
      const { element } = await mount(MenuItemController, {
        inactive: true,
        slots: { default: 'Send all 3 failed', description: 'Select them in the list first' }
      })

      expect(element.dataset.inactive).toBe('true')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:data-[inactive=true]:text-hint', 'tw:data-[inactive=true]:cursor-not-allowed']))
      expect(element.getAttribute('aria-disabled')).toBe('true')
      element.focus()
      expect(document.activeElement).toBe(element)
    })

    test('a description sits under the label', async () => {
      const { element } = await mount(MenuItemController, { slots: { default: 'Open in Documents', description: 'Opens the preview first' } })
      const description = labelOf(element).nextElementSibling

      expect(description.textContent).toBe('Opens the preview first')
      expect(description.classList).toContain('tw:text-ink-muted')
    })

    test('a trailing count sits at the right, in tabular figures', async () => {
      const { element } = await mount(MenuItemController, { slots: { default: 'Failed', trailingText: '1,180' } })
      const trailing = element.lastElementChild

      expect(trailing.textContent).toBe('1,180')
      expect([...trailing.classList]).toEqual(expect.arrayContaining(['tw:ml-auto', 'tw:tabular-nums']))
    })

    test('a leading visual comes first, lined up with the label', async () => {
      const { element } = await mount(MenuItemController, { slots: { default: 'Send again', leadingVisual: { values: { name: 'retry' } } } })

      expect(element.firstElementChild).toBe(iconOf(element))
      expect(iconOf(element).getAttribute('data-yo-common--icon-name-value')).toBe('retry')
      expect(iconOf(element).classList).toContain('tw:mt-0.5')
    })

    test.each([[true, 'true'], [false, 'false']])('a single choice is a menuitemradio with a check shown by aria-checked (selected: %s)', async (selected, checked) => {
      const { element } = await mount(MenuItemController, { values: { selection: 'single', selected }, slots: { default: 'Any time' } })

      expect(element.getAttribute('role')).toBe('menuitemradio')
      expect(element.getAttribute('aria-checked')).toBe(checked)
      expect(iconOf(element).getAttribute('data-yo-common--icon-name-value')).toBe('check')
      expect([...iconOf(element).classList]).toEqual(expect.arrayContaining(CHECK_LOOK))
    })

    test.each([[true, 'true'], [false, 'false']])('a multiple choice is a menuitemcheckbox with a drawn checkbox (selected: %s)', async (selected, checked) => {
      const { element } = await mount(MenuItemController, { values: { selection: 'multiple', selected }, slots: { default: 'Failed' } })
      const box = element.firstElementChild

      expect(element.getAttribute('role')).toBe('menuitemcheckbox')
      expect(element.getAttribute('aria-checked')).toBe(checked)
      expect(box.localName).toBe('span')
      expect(box.getAttribute('aria-hidden')).toBe('true')
      expect(element.querySelector('input')).toBeNull()
      expect([...box.classList]).toEqual(expect.arrayContaining(CHECKBOX_LOOK))
    })
  })

  describe('#select', () => {
    const clickAndListen = async (args) => {
      const { element } = await mount(MenuItemController, args)
      const closes = []
      element.addEventListener('yo-common--menu-item:close', () => closes.push(true))
      const click = new window.MouseEvent('click', { bubbles: true, cancelable: true })
      element.dispatchEvent(click)
      return { closes, click }
    }

    test.each([
      ['an action', {}],
      ['a single choice', { values: { selection: 'single' } }]
    ])('%s asks its menu to close', async (_, args) => {
      const { closes } = await clickAndListen({ ...args, ...SEND_AGAIN })

      expect(closes).toHaveLength(1)
    })

    test('a multiple choice leaves its menu open', async () => {
      const { closes } = await clickAndListen({ values: { selection: 'multiple' }, ...SEND_AGAIN })

      expect(closes).toHaveLength(0)
    })

    test('an inactive item stops the click and leaves its menu open', async () => {
      const { closes, click } = await clickAndListen({ inactive: true, slots: { default: 'Send all', description: 'Select them first' } })

      expect(click.defaultPrevented).toBe(true)
      expect(closes).toHaveLength(0)
    })
  })
})
