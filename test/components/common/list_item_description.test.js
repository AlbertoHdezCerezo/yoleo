/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import ListItemDescription from '../../../src/components/common/list_item_description_controller.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import { FakeResizeObserver } from '../../support/resize_observer.js'
import * as Components from '../../../src/components/index.js'

const PATH = '/YoLeo/Papers to read/2026/Spring'
const LINE_CLASSES = ['tw:grid', 'tw:grid-cols-[16px_minmax(0,1fr)]', 'tw:gap-x-2.5', 'tw:items-center', 'tw:min-h-[18px]']

// Stimulus reports value changes from a MutationObserver; the line measures itself on the next frame after a resize.
const nextTick = () => new Promise(resolve => setTimeout(resolve))
const nextFrame = () => new Promise(resolve => window.requestAnimationFrame(resolve))

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

/**
 * Stands in for the layout: the line ends `room` px from the left, and each span is 1 px per character of its text.
 *
 * @param {number} room
 */
const layOut = (room) => {
  window.HTMLDivElement.prototype.getBoundingClientRect = () => ({ right: room })
  window.HTMLSpanElement.prototype.getBoundingClientRect = function () { return { right: this.textContent.length } }
}

const cellOf = element => element.firstElementChild
const textOf = element => element.querySelector(':scope > [data-controller="yo-common--text"]')
const stateOf = element => textOf(element).querySelector('[data-controller="yo-common--text"]')
const shownPathOf = element => element.querySelector('[data-yo-common--list-item-description-target="shortenedPath"]')
const wholePathOf = element => element.querySelector('[data-yo-common--list-item-description-target="wholePath"]')

/** Mounts a line inside a host whose own render() can place it again with other options, as a ListItem does. */
const mountRerenderable = async (args) => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  register(application, Components)
  render(ListItemDescription.render(args), container)
  await application.start()
  await nextTick()
  return {
    element: container.firstElementChild,
    rerender: async (newArgs) => {
      render(ListItemDescription.render(newArgs), container)
      await nextTick()
    },
    stop: () => {
      application.stop()
      container.remove()
    }
  }
}

describe('ListItemDescription', () => {
  beforeAll(() => {
    window.ResizeObserver = FakeResizeObserver
    register(new Application(), Components)
  })

  afterEach(() => {
    delete window.HTMLDivElement.prototype.getBoundingClientRect
    delete window.HTMLSpanElement.prototype.getBoundingClientRect
  })

  describe('constructor', () => {
    test('refuses a tone outside its list', () => {
      const error = errorFrom(() => ListItemDescription.render({ tone: 'brand', slots: { default: 'PDF' } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--list-item-description')
    })

    test('refuses a path that wraps', () => {
      const error = errorFrom(() => ListItemDescription.render({ path: true, wrap: true, slots: { default: PATH } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--list-item-description')
    })

    test('refuses a missing text', () => {
      const error = errorFrom(() => ListItemDescription.render())

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--list-item-description')
    })

    test('refuses an icon outside the set with the Icon\'s own error', () => {
      const error = errorFrom(() => ListItemDescription.render({ slots: { icon: { values: { name: 'unicorn' } }, default: 'PDF' } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--icon')
    })
  })

  describe('.render', () => {
    test('renders a div on the icon grid, muted, cut and not a path by default', async () => {
      const { element } = await mount(ListItemDescription, { slots: { default: 'PDF · 4.8 MB' } })

      expect(element.localName).toBe('div')
      expect([...element.classList]).toEqual(expect.arrayContaining([...LINE_CLASSES, 'tw:text-ink-muted']))
      expect(element.dataset.tone).toBe('muted')
      expect(element.dataset.wrap).toBe('false')
      expect(element.dataset.path).toBe('false')
    })

    test.each([
      ['muted', 'tw:text-ink-muted'],
      ['ink', 'tw:text-ink'],
      ['success', 'tw:text-success'],
      ['attention', 'tw:text-attention'],
      ['danger', 'tw:text-danger']
    ])('the %s tone colours the line, and the icon cell inherits it', async (tone, colour) => {
      const { element } = await mount(ListItemDescription, { tone, slots: { icon: { values: { name: 'pulse' } }, default: 'PDF' } })

      expect(element.dataset.tone).toBe(tone)
      expect(element.classList).toContain(colour)
      expect(cellOf(element).className).toBe('tw:flex')
      expect(cellOf(element).querySelector('svg').getAttribute('class')).not.toMatch(/tw:text-/)
    })

    test('without an icon, keeps the icon cell, empty', async () => {
      const { element } = await mount(ListItemDescription, { slots: { default: 'The page could not be read.' } })

      expect(cellOf(element).localName).toBe('span')
      expect(cellOf(element).children).toHaveLength(0)
      expect(textOf(element).textContent.trim()).toBe('The page could not be read.')
    })

    test('the text is a small, muted, tabular Text, cut on one line', async () => {
      const { element } = await mount(ListItemDescription, { slots: { default: 'PDF · 4.8 MB' } })

      expect(textOf(element).dataset).toEqual(expect.objectContaining({ size: 'small', tone: 'muted', tabular: 'true', truncate: 'oneLine' }))
    })

    test('wrapping, writes data-wrap and leaves the text whole', async () => {
      const { element } = await mount(ListItemDescription, { wrap: true, slots: { default: 'The site asked for a sign-in.' } })

      expect(element.dataset.wrap).toBe('true')
      expect(textOf(element).dataset.truncate).toBe('none')
    })

    test.each([
      ['muted', 'muted'],
      ['ink', 'default'],
      ['success', 'success'],
      ['attention', 'attention'],
      ['danger', 'danger']
    ])('with the %s tone, the state word is a Text of the %s tone, then " · " and the text', async (tone, textTone) => {
      const { element } = await mount(ListItemDescription, { tone, slots: { state: 'Failed', default: 'PDF · 4.8 MB' } })

      expect(stateOf(element).dataset.tone).toBe(textTone)
      expect(stateOf(element).textContent).toBe('Failed')
      expect(textOf(element).textContent.replace(/\s+/g, ' ').trim()).toBe('Failed · PDF · 4.8 MB')
    })

    test('a path that fits is shown whole, hidden from screen readers, with the whole path for them', async () => {
      layOut(200)
      const { element } = await mount(ListItemDescription, { path: true, slots: { default: PATH } })
      await nextTick()

      expect(element.dataset.path).toBe('true')
      expect(shownPathOf(element).textContent).toBe(PATH)
      expect(shownPathOf(element).getAttribute('aria-hidden')).toBe('true')
      expect(wholePathOf(element).textContent).toBe(PATH)
      expect(wholePathOf(element).classList).toContain('tw:sr-only')
    })
  })

  describe('#shortenedPathValueChanged', () => {
    test.each([
      [25, '/YoLeo/…/2026/Spring'],
      [16, '/YoLeo/…/Spring'],
      [5, '/YoLeo/…/Spring']
    ])('in %i px, drops middle folders until it fits, keeping the first and the last: %s', async (room, shortened) => {
      layOut(room)
      const { element } = await mount(ListItemDescription, { path: true, slots: { default: PATH } })
      await nextTick()

      expect(shownPathOf(element).textContent).toBe(shortened)
      expect(wholePathOf(element).textContent).toBe(PATH)
    })
  })

  describe('#shortenedPathTargetConnected', () => {
    test('measures again from the whole path when its room changes', async () => {
      layOut(16)
      const { element } = await mount(ListItemDescription, { path: true, slots: { default: PATH } })
      await nextTick()

      layOut(25)
      FakeResizeObserver.resize(element)
      await nextFrame()
      await nextTick()

      expect(shownPathOf(element).textContent).toBe('/YoLeo/…/2026/Spring')
    })

    test('measures a new path from whole', async () => {
      layOut(16)
      const line = await mountRerenderable({ path: true, slots: { default: PATH } })

      await line.rerender({ path: true, slots: { default: '/Notes/2026' } })

      expect(shownPathOf(line.element).textContent).toBe('/Notes/2026')
      expect(wholePathOf(line.element).textContent).toBe('/Notes/2026')
      line.stop()
    })
  })

  describe('#disconnect', () => {
    test('stops watching its room', async () => {
      layOut(200)
      const { element } = await mount(ListItemDescription, { path: true, slots: { default: PATH } })
      const before = FakeResizeObserver.observers.size

      element.remove()
      await nextTick()

      expect(FakeResizeObserver.observers.size).toBe(before - 1)
    })
  })
})
