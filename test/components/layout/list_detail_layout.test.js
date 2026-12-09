/**
 * @jest-environment jsdom
 */
import { ListDetailLayoutController } from '../../../src/components/layout/list_detail_layout_controller.js'
import { html } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { mount } from '../../support/components.js'

const LIST = html`<ul><li>Annual report 2025</li><li>Attention is all you need</li></ul>`
const DETAIL = html`<p>Annual report 2025 is on your reMarkable.</p>`
const PLACEHOLDER = {
  slots: {
    visual: { values: { name: 'list' } },
    heading: 'Select a download',
    description: 'Its details and log appear here.'
  }
}

const SPLIT = ['tw:flex-1', 'tw:flex', 'tw:min-h-0']
const COLUMN = ['tw:w-[480px]', 'tw:shrink-0', 'tw:overflow-y-auto', 'tw:border-r', 'tw:border-line']
const PANE = ['tw:flex-1', 'tw:min-w-0', 'tw:overflow-y-auto', 'tw:px-10', 'tw:py-8']
const PLACEHOLDER_HOLDER = ['tw:flex', 'tw:min-h-full', 'tw:flex-col', 'tw:justify-center']

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const blankslatesIn = element => [...element.querySelectorAll('[data-component="common--blankslate"]')]

describe('ListDetailLayout', () => {
  describe('.render', () => {
    test('renders a div that fills the height left, with the list column and the pane side by side', async () => {
      const { element } = await mount(ListDetailLayoutController, { slots: { list: LIST, placeholder: PLACEHOLDER } })

      expect(element.localName).toBe('div')
      expect(element.dataset.component).toBe('layout--list-detail-layout')
      expect([...element.classList]).toEqual(expect.arrayContaining(SPLIT))
      expect(element.children).toHaveLength(2)
    })

    test('the list column is 480px wide, scrolls on its own and holds the list', async () => {
      const { element } = await mount(ListDetailLayoutController, { slots: { list: LIST, placeholder: PLACEHOLDER } })
      const column = element.firstElementChild

      expect(column.localName).toBe('div')
      expect([...column.classList]).toEqual(expect.arrayContaining(COLUMN))
      expect(column.querySelector('ul').textContent).toBe('Annual report 2025Attention is all you need')
    })

    test('the pane takes the rest of the width and scrolls on its own', async () => {
      const { element } = await mount(ListDetailLayoutController, { slots: { list: LIST, placeholder: PLACEHOLDER } })
      const pane = element.lastElementChild

      expect(pane.localName).toBe('div')
      expect([...pane.classList]).toEqual(expect.arrayContaining(PANE))
    })

    test('the two sides are plain containers, with no landmark or ARIA of their own', async () => {
      const { element } = await mount(ListDetailLayoutController, { slots: { list: LIST, placeholder: PLACEHOLDER } })

      expect(element.getAttribute('role')).toBeNull()
      ;[...element.children].forEach(side => {
        expect(side.getAttributeNames().filter(name => name === 'role' || name.startsWith('aria-'))).toEqual([])
      })
    })

    test('with a detail, the pane shows it from the top, with no placeholder', async () => {
      const { element } = await mount(ListDetailLayoutController, { slots: { list: LIST, detail: DETAIL, placeholder: PLACEHOLDER } })
      const pane = element.lastElementChild

      expect(pane.children).toHaveLength(1)
      expect(pane.firstElementChild.textContent).toBe('Annual report 2025 is on your reMarkable.')
      expect(blankslatesIn(element)).toEqual([])
    })

    test.each([
      ['without a detail', { list: LIST, placeholder: PLACEHOLDER }],
      ['with an empty detail', { list: LIST, detail: null, placeholder: PLACEHOLDER }]
    ])('%s, the pane shows the placeholder as a normal Blankslate, centred in a holder as tall as the pane', async (_, slots) => {
      const { element } = await mount(ListDetailLayoutController, { slots })
      const [placeholder] = blankslatesIn(element)
      const holder = element.lastElementChild.firstElementChild

      expect([...holder.classList]).toEqual(expect.arrayContaining(PLACEHOLDER_HOLDER))
      expect(holder.children).toHaveLength(1)
      expect(holder.firstElementChild).toBe(placeholder)
      expect(placeholder.dataset.size).toBe('normal')
      expect(placeholder.querySelector('h2').textContent).toBe('Select a download')
      expect(placeholder.querySelector('p').textContent).toBe('Its details and log appear here.')
    })

    test('replaces a size passed in the placeholder slot', async () => {
      const { element } = await mount(ListDetailLayoutController, {
        slots: { list: LIST, placeholder: { ...PLACEHOLDER, size: 'spacious' } }
      })

      expect(blankslatesIn(element)[0].dataset.size).toBe('normal')
    })

    test.each([
      ['a missing list', { slots: { placeholder: PLACEHOLDER } }],
      ['a missing placeholder', { slots: { list: LIST } }],
      ['a missing placeholder, even with a detail', { slots: { list: LIST, detail: DETAIL } }],
      ['a tag other than div', { tag: 'section', slots: { list: LIST, placeholder: PLACEHOLDER } }]
    ])('refuses %s', (_, args) => {
      const error = errorFrom(() => ListDetailLayoutController.render(args))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-layout--list-detail-layout')
    })

    test('refuses a placeholder without a heading, through Blankslate', () => {
      const error = errorFrom(() => ListDetailLayoutController.render({ slots: { list: LIST, placeholder: { slots: { description: 'Its details appear here.' } } } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--blankslate')
    })
  })
})
