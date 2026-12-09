/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { ListComponent } from '../../../../src/lib/ui_framework/components/list_component.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import { FakeResizeObserver } from '../../../support/resize_observer.js'
import * as Components from '../../../../src/app/components/index.js'

// interactive: each row has a title button to hold the focus
const row = title => ({ values: { interactive: true }, slots: { default: title } })
const ROWS = [row('Annual report 2025'), row('Slides from the talk'), row('Attention is all you need')]
const SELECTABLE = ROWS.map(item => ({ ...item, values: { ...item.values, selectLabel: `Select ${item.slots.default}` } }))

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const rowsOf = element => [...element.children]
const titlesOf = element => rowsOf(element).map(item => item.querySelector('[id$="-title"]').textContent)

describe('List', () => {
  beforeAll(() => {
    window.ResizeObserver = FakeResizeObserver
    register(new Application(), Components)
  })

  describe('constructor', () => {
    test('refuses any tag but ul', () => {
      const error = errorFrom(() => ListComponent.render({ tag: 'div', slots: { items: ROWS } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-ui--list')
    })
  })

  describe('.render', () => {
    test('renders a ul with an li per item, in order, not selecting and not busy', async () => {
      const { element } = await mount(ListComponent, { aria: { label: 'Downloads' }, slots: { items: ROWS } })

      expect(element.localName).toBe('ul')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:m-0', 'tw:p-0', 'tw:list-none', 'tw:flex', 'tw:flex-col']))
      expect(element.getAttribute('aria-label')).toBe('Downloads')
      expect(rowsOf(element).map(item => item.localName)).toEqual(['li', 'li', 'li'])
      expect(titlesOf(element)).toEqual(['Annual report 2025', 'Slides from the talk', 'Attention is all you need'])
      expect(element.dataset.selecting).toBe('false')
      expect(element.hasAttribute('aria-busy')).toBe(false)
    })

    test('not selecting, tells no row to select: no checkbox, and the title buttons stay', async () => {
      const { element } = await mount(ListComponent, { slots: { items: SELECTABLE } })

      rowsOf(element).forEach(item => {
        expect(item.querySelector('input[type="checkbox"]')).toBeNull()
        expect(item.querySelector('[id$="-title"]').closest('button')).not.toBeNull()
      })
    })

    test('selecting, writes data-selecting and puts every row in select mode: its checkbox, no title button', async () => {
      const { element } = await mount(ListComponent, { selecting: true, slots: { items: SELECTABLE } })

      expect(element.dataset.selecting).toBe('true')
      rowsOf(element).forEach(item => {
        expect(item.querySelector('input[type="checkbox"]')).not.toBeNull()
        expect(item.querySelector('[id$="-title"]').closest('button')).toBeNull()
      })
    })

    test('selecting, raises the rows\' ArgumentError for a row with no select label', () => {
      // the rows are completed, and so checked, when the list's template is written
      const error = errorFrom(() => render(ListComponent.render({ selecting: true, slots: { items: ROWS } }), document.createElement('div')))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-ui--list-item')
    })

    test('busy with no items, is aria-busy and shows four loading rows hidden from screen readers', async () => {
      const { element } = await mount(ListComponent, { values: { busy: true } })

      expect(element.getAttribute('aria-busy')).toBe('true')
      expect(rowsOf(element)).toHaveLength(4)
      rowsOf(element).forEach(item => {
        expect(item.localName).toBe('li')
        expect(item.getAttribute('aria-hidden')).toBe('true')
        expect([...item.querySelectorAll('[data-controller="yo-ui--skeleton"]')].map(line => line.dataset.variant)).toEqual(['title', 'text', 'text'])
      })
    })

    test('busy with items, shows the items', async () => {
      const { element } = await mount(ListComponent, { values: { busy: true }, slots: { items: ROWS } })

      expect(element.getAttribute('aria-busy')).toBe('true')
      expect(titlesOf(element)).toHaveLength(3)
    })

    test('with no items and not busy, renders nothing inside', async () => {
      const { element } = await mount(ListComponent)

      expect(element.children).toHaveLength(0)
    })

    test('rendered again with a changed item, keeps the other rows\' elements and the focus inside them', async () => {
      const container = document.createElement('div')
      document.body.append(container)
      const application = new Application(container)
      register(application, Components)
      render(ListComponent.render({ slots: { items: ROWS } }), container)
      await application.start()
      const element = container.firstElementChild
      const [first, second] = rowsOf(element)
      second.querySelector('button').focus()

      render(ListComponent.render({ slots: { items: [row('Annual report 2026'), ...ROWS.slice(1)] } }), container)

      expect(titlesOf(element)[0]).toBe('Annual report 2026')
      expect(rowsOf(element).slice(0, 2)).toEqual([first, second])
      expect(document.activeElement).toBe(second.querySelector('button'))
      application.stop()
      container.remove()
    })
  })
})
