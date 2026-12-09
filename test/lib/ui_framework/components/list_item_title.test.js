/**
 * @jest-environment jsdom
 */
import { jest } from '@jest/globals'
import { Application } from '@hotwired/stimulus'
import { ListItemTitleComponent } from '../../../../src/lib/ui_framework/components/list_item_title_component.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import { FakeResizeObserver } from '../../../support/resize_observer.js'
import * as Components from '../../../../src/app/components/index.js'

const TITLE = 'Annual report 2025'
// as ListItem renders it
const AS_IN_A_ROW = { id: 'download-7-title', size: 'large', slots: { default: TITLE } }
// Tooltip's medium delay, and a little more: how long the pointer rests on a cut title before its tooltip opens.
const TOOLTIP_MEDIUM_DELAY = 450

// Stimulus reports value changes from a MutationObserver; the title measures itself on the next frame.
const nextTick = () => new Promise(resolve => setTimeout(resolve))
const nextFrame = () => new Promise(resolve => window.requestAnimationFrame(resolve))

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const tooltipOf = element => element.querySelector('#download-7-title-tooltip')
const wordsOf = element => element.querySelector('[data-yo-ui--list-item-title-target="words"]')
const bubbleOf = element => element.querySelector('#download-7-title-tooltip-bubble')

/**
 * Stands in for the layout: the title's words are `content` px tall in `room` px (two lines), for every span (the
 * words are rendered again when the tooltip wraps them), and the title is told so.
 *
 * @param {Element} title
 * @param {{ content: number, room: number }} heights
 */
const measure = async (title, { content, room }) => {
  Object.defineProperty(window.HTMLSpanElement.prototype, 'scrollHeight', { configurable: true, get: () => content })
  Object.defineProperty(window.HTMLSpanElement.prototype, 'clientHeight', { configurable: true, get: () => room })
  FakeResizeObserver.resize(wordsOf(title))
  await nextFrame()
  await nextTick()
}

describe('ListItemTitle', () => {
  beforeAll(() => {
    window.ResizeObserver = FakeResizeObserver
    register(new Application(), Components)
  })

  afterEach(() => {
    delete window.HTMLElement.prototype.showPopover
    delete window.HTMLElement.prototype.hidePopover
    delete window.HTMLSpanElement.prototype.scrollHeight
    delete window.HTMLSpanElement.prototype.clientHeight
    jest.restoreAllMocks()
  })

  describe('constructor', () => {
    test('refuses a missing title, as a Text does', () => {
      const error = errorFrom(() => ListItemTitleComponent.render())

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-ui--list-item-title')
    })
  })

  describe('.render', () => {
    test('renders as the Text it is, with the options it is given, its words in a block cut after two lines', async () => {
      const { element } = await mount(ListItemTitleComponent, { ...AS_IN_A_ROW, weight: 'semibold' })

      expect(element.localName).toBe('span')
      expect(element.id).toBe('download-7-title')
      expect(element.dataset).toEqual(expect.objectContaining({ size: 'large', weight: 'semibold' }))
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:block', 'tw:min-w-0', 'tw:font-content', 'tw:text-base']))
      expect([...wordsOf(element).classList]).toEqual(['tw:min-w-0', 'tw:line-clamp-2', 'tw:wrap-break-word'])
      expect(element.textContent).toBe(TITLE)
    })

    test('with a marker, puts its word first, for screen readers only', async () => {
      const { element } = await mount(ListItemTitleComponent, { ...AS_IN_A_ROW, values: { marker: 'Unread' } })

      expect(element.firstElementChild.classList).toContain('tw:sr-only')
      expect(element.textContent).toBe(`Unread ${TITLE}`)
    })
  })

  describe('#connect', () => {
    test('a title that fits has no tooltip', async () => {
      const { element } = await mount(ListItemTitleComponent, AS_IN_A_ROW)

      await measure(element, { content: 52, room: 52 })

      expect(tooltipOf(element)).toBeNull()
    })

    test('a cut title shows in full in a tooltip on its words, which points no ARIA at its bubble', async () => {
      const { element } = await mount(ListItemTitleComponent, AS_IN_A_ROW)

      await measure(element, { content: 78, room: 52 })

      expect(tooltipOf(element).contains(wordsOf(element))).toBe(true)
      expect(bubbleOf(element).textContent).toBe(TITLE)
      expect(element.querySelector('[aria-describedby], [aria-labelledby]')).toBeNull()
    })

    test('the tooltip goes once the title fits again', async () => {
      const { element } = await mount(ListItemTitleComponent, AS_IN_A_ROW)
      await measure(element, { content: 78, room: 52 })

      await measure(element, { content: 52, room: 52 })

      expect(tooltipOf(element)).toBeNull()
      expect(element.textContent).toBe(TITLE)
    })

    // With nothing focusable around it, its tooltip opens on hover only, which Tooltip accepts because the bubble
    // repeats the title (#38). The marker's word makes the title's text differ from the bubble's.
    test.each([
      ['a title', {}],
      ['an unread title', { values: { marker: 'Unread' } }]
    ])('%s with nothing focusable around it, once cut, opens its tooltip on hover', async (_, extra) => {
      const reported = []
      jest.spyOn(Application.prototype, 'handleError').mockImplementation(error => reported.push(error))
      // jsdom has no popover API: the browser's part is stood in for
      window.HTMLElement.prototype.showPopover = function () { this.dataset.open = 'true' }
      window.HTMLElement.prototype.hidePopover = function () { delete this.dataset.open }
      const { element } = await mount(ListItemTitleComponent, { ...AS_IN_A_ROW, ...extra })
      await measure(element, { content: 78, room: 52 })

      wordsOf(element).dispatchEvent(new window.Event('pointerenter'))
      await new Promise(resolve => setTimeout(resolve, TOOLTIP_MEDIUM_DELAY))

      expect(reported).toEqual([])
      expect(bubbleOf(element).dataset.open).toBe('true')
    })
  })

  describe('#disconnect', () => {
    test('stops watching its room', async () => {
      const { element } = await mount(ListItemTitleComponent, AS_IN_A_ROW)
      const before = FakeResizeObserver.observers.size

      element.remove()
      await nextTick()

      expect(FakeResizeObserver.observers.size).toBe(before - 1)
    })
  })
})
