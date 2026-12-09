/**
 * @jest-environment jsdom
 */
import { jest } from '@jest/globals'
import { Application } from '@hotwired/stimulus'
import { TooltipController } from '../../../src/components/common/tooltip_controller.js'
import { BaseComponent, html } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { mount } from '../../support/components.js'
import { isPopoverOpen, restorePopoverMethods, stubPopoverMethods } from '../../support/popover.js'

// A component that offers a tooltip slot, as Button (#37) does: it is the trigger, and points its ARIA at the bubble.
class Host extends BaseComponent {
  static {
    this.identifier = 'yo-test--host'
    this.defaultTag('button')
    this.rendersOne('tooltip', { component: TooltipController })
    this.aria({ describedby: ({ id }) => `${id}-tooltip-bubble` })
  }

  static template () {
    return html`Download${this.slots.tooltip?.render({ id: `${this.id}-tooltip` })}`
  }
}

// A tree item out of the Tab order (a roving tabindex), with a name that can't take focus as the tooltip's trigger.
class RovingItem extends BaseComponent {
  static {
    this.identifier = 'yo-test--roving-item'
    this.defaultTag('li')
    this.attribute({ role: 'treeitem', tabindex: '-1' })
  }

  static template () {
    return html`<div>${TooltipController.render({ id: 'name', slots: { trigger: html`<span>Attention Is All You Need</span>`, default: 'Attention Is All You Need' } })}</div>`
  }
}

beforeEach(stubPopoverMethods)
afterEach(restorePopoverMethods)
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

const bubbleOf = element => element.querySelector('[role="tooltip"]')
const pointer = (element, type) => element.dispatchEvent(new Event(type))
const pressEscape = () => {
  const event = new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
  document.activeElement.dispatchEvent(event)
  return event
}

// jsdom has no layout, so every box measures 0: the window's size and the trigger's and bubble's boxes are
// stood in for. The bubble is 100×24 and the window 800×600 unless a test says otherwise.
const standInLayout = (element, { trigger: [left, top, width = 80, height = 36], viewport: [vw, vh] = [800, 600] }) => {
  jest.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(vw)
  jest.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(vh)
  jest.spyOn(element.querySelector('button'), 'getBoundingClientRect').mockReturnValue(new window.DOMRect(left, top, width, height))
  jest.spyOn(bubbleOf(element), 'getBoundingClientRect').mockReturnValue(new window.DOMRect(0, 0, 100, 24))
}
const positionOf = bubble => ({ left: parseFloat(bubble.style.left), top: parseFloat(bubble.style.top) })

const withButton = (args = {}) => ({
  ...args,
  slots: { trigger: html`<button type="button">Download</button>`, default: 'Up to 100 MB', ...args.slots }
})

describe('Tooltip', () => {
  describe('.render', () => {
    test('renders a span with no box of its own, holding the trigger and the bubble with the words', async () => {
      const { element } = await mount(TooltipController, withButton({ id: 'size' }))
      const bubble = bubbleOf(element)

      expect(element.localName).toBe('span')
      expect(element.classList).toContain('tw:contents')
      expect(element.firstElementChild.localName).toBe('button')
      expect(bubble.localName).toBe('span')
      expect(bubble.id).toBe('size-bubble')
      expect(bubble.getAttribute('popover')).toBe('manual')
      expect(bubble.getAttribute('aria-hidden')).toBe('true')
      expect(bubble.textContent).toBe('Up to 100 MB')
    })

    test('in a host\'s tooltip slot, the text shorthand renders the same as the default slot', async () => {
      const { element: shorthand } = await mount(Host, { id: 'download', slots: { tooltip: 'Up to 100 MB' } })
      const { element: full } = await mount(Host, { id: 'download', slots: { tooltip: { slots: { default: 'Up to 100 MB' } } } })

      expect(shorthand.outerHTML).toBe(full.outerHTML)
      expect(bubbleOf(shorthand).id).toBe('download-tooltip-bubble')
    })

    test.each([
      ['type', 'hint'],
      ['direction', 'north'],
      ['delay', 'instant']
    ])('refuses a %s outside its list', async (name, value) => {
      await mount(TooltipController, withButton()) // registers the component

      expect(() => TooltipController.render(withButton({ values: { [name]: value } }))).toThrow(ArgumentError)
    })
  })

  describe('#connect', () => {
    test('describes the trigger with the bubble, keeping the ids already there', async () => {
      const { element } = await mount(TooltipController, withButton({
        id: 'size',
        slots: { trigger: html`<button type="button" aria-describedby="size-hint">Download</button>` }
      }))

      expect(element.querySelector('button').getAttribute('aria-describedby')).toBe('size-hint size-bubble')
    })

    test('labels the trigger with the bubble for type label', async () => {
      const { element } = await mount(TooltipController, withButton({ id: 'add', values: { type: 'label' } }))
      const trigger = element.querySelector('button')

      expect(trigger.getAttribute('aria-labelledby')).toBe('add-bubble')
      expect(trigger.hasAttribute('aria-describedby')).toBe(false)
    })

    test('uses the first focusable element of the trigger slot', async () => {
      const { element } = await mount(TooltipController, withButton({
        id: 'policy',
        slots: { trigger: html`<p>Read the <a href="https://example.com/privacy">privacy policy</a></p>` }
      }))

      expect(element.querySelector('a').getAttribute('aria-describedby')).toBe('policy-bubble')
      expect(element.querySelector('p').hasAttribute('aria-describedby')).toBe(false)
    })

    test('without a trigger slot, belongs to the closest focusable ancestor and leaves its ARIA to it', async () => {
      const { element: host } = await mount(Host, { id: 'download', slots: { tooltip: 'Up to 100 MB' } })
      host.focus()

      expect(isPopoverOpen(bubbleOf(host))).toBe(true)
      expect(host.getAttribute('aria-describedby')).toBe('download-tooltip-bubble')
      expect(host.hasAttribute('aria-labelledby')).toBe(false)
    })

    test('with a trigger that can\'t take focus, opens on keyboard focus of its tree item, and points no ARIA at the bubble', async () => {
      const { element: item } = await mount(RovingItem)
      const name = item.querySelector('span span')

      item.focus()
      expect(isPopoverOpen(bubbleOf(item))).toBe(true)
      item.blur()
      expect(isPopoverOpen(bubbleOf(item))).toBe(false)
      expect(name.hasAttribute('aria-describedby')).toBe(false)
      expect(item.hasAttribute('aria-describedby')).toBe(false)
    })

    test('with a trigger that can\'t take focus, opens on hover over it, not over the rest of its item', async () => {
      jest.useFakeTimers()
      const { element: item } = await mount(RovingItem)
      const name = item.querySelector('span span')

      pointer(item, 'pointerenter')
      jest.advanceTimersByTime(1000)
      expect(isPopoverOpen(bubbleOf(item))).toBe(false)
      pointer(name, 'pointerenter')
      jest.advanceTimersByTime(1000)
      expect(isPopoverOpen(bubbleOf(item))).toBe(true)
    })

    test('with a trigger and nothing focusable around it, opens on hover only, and points no ARIA at the bubble', async () => {
      jest.useFakeTimers()
      const reported = []
      jest.spyOn(Application.prototype, 'handleError').mockImplementation(error => reported.push(error))
      const { element } = await mount(TooltipController, {
        slots: { trigger: html`<span>Attention Is All You Need</span>`, default: 'Attention Is All You Need' }
      })
      const name = element.querySelector('span')

      pointer(name, 'pointerenter')
      jest.advanceTimersByTime(1000)
      expect(isPopoverOpen(bubbleOf(element))).toBe(true)
      pointer(name, 'pointerleave')
      jest.advanceTimersByTime(1000)
      expect(isPopoverOpen(bubbleOf(element))).toBe(false)
      expect(name.hasAttribute('aria-describedby')).toBe(false)
      expect(reported).toEqual([])
    })

    test('reports new words on a trigger nothing around takes focus, and never opens', async () => {
      jest.useFakeTimers()
      const reported = []
      jest.spyOn(Application.prototype, 'handleError').mockImplementation(error => reported.push(error))
      const { element } = await mount(TooltipController, { slots: { trigger: html`<span>ⓘ</span>`, default: 'Up to 100 MB' } })

      pointer(element.querySelector('span'), 'pointerenter')
      jest.advanceTimersByTime(1000)

      expect(isPopoverOpen(bubbleOf(element))).toBe(false)
      expect(reported).toEqual([expect.any(ArgumentError)])
      expect(reported[0].component).toBe('yo-common--tooltip')
    })

    test('reports nothing to belong to, without a trigger slot or a focusable ancestor, through Stimulus\'s error handler', async () => {
      const reported = []
      jest.spyOn(Application.prototype, 'handleError').mockImplementation(error => reported.push(error))

      await mount(TooltipController, { slots: { default: 'Up to 100 MB' } })

      expect(reported).toEqual([expect.any(ArgumentError)])
      expect(reported[0].component).toBe('yo-common--tooltip')
    })

    test('opens at once on keyboard focus of the trigger, and closes on blur', async () => {
      const { element } = await mount(TooltipController, withButton())
      const trigger = element.querySelector('button')

      trigger.focus()
      expect(isPopoverOpen(bubbleOf(element))).toBe(true)

      trigger.blur()
      expect(isPopoverOpen(bubbleOf(element))).toBe(false)
    })

    test('does not open when the trigger gets focus from a click', async () => {
      const { element } = await mount(TooltipController, withButton())
      const trigger = element.querySelector('button')
      // jsdom matches :focus-visible on any focus; a browser doesn't after a click
      jest.spyOn(trigger, 'matches').mockImplementation(selector => selector !== ':focus-visible')

      trigger.focus()

      expect(isPopoverOpen(bubbleOf(element))).toBe(false)
    })

    test('follows the trigger when the page scrolls', async () => {
      const { element } = await mount(TooltipController, withButton())
      standInLayout(element, { trigger: [300, 300] })
      element.querySelector('button').focus()

      standInLayout(element, { trigger: [300, 60] }) // the page scrolled the trigger up
      document.dispatchEvent(new Event('scroll'))

      expect(positionOf(bubbleOf(element))).toEqual({ left: 290, top: 60 + 36 + 4 })
    })

    test('follows the trigger when the window is resized', async () => {
      const { element } = await mount(TooltipController, withButton())
      standInLayout(element, { trigger: [300, 300] })
      element.querySelector('button').focus()

      standInLayout(element, { trigger: [100, 300] }) // the trigger moved with the narrower window
      window.dispatchEvent(new Event('resize'))

      expect(positionOf(bubbleOf(element))).toEqual({ left: 90, top: 300 + 36 + 4 })
    })

    test('closes when the page scrolls its trigger out of the viewport', async () => {
      const { element } = await mount(TooltipController, withButton())
      standInLayout(element, { trigger: [300, 300] })
      element.querySelector('button').focus()

      standInLayout(element, { trigger: [300, -316] }) // scrolled above the top
      document.dispatchEvent(new Event('scroll'))

      expect(isPopoverOpen(bubbleOf(element))).toBe(false)
    })

    describe('placing the bubble', () => {
      // The trigger is 80×36 at (300, 300) unless a test says otherwise; the bubble is 4px away.
      const openAt = async (direction, trigger, viewport) => {
        const { element } = await mount(TooltipController, withButton({ values: { direction } }))
        standInLayout(element, { trigger, viewport })
        element.querySelector('button').focus()
        return positionOf(bubbleOf(element))
      }

      test.each([
        ['s', 'below, centred', { left: 290, top: 340 }],
        ['n', 'above, centred', { left: 290, top: 272 }],
        ['e', 'to the right, centred', { left: 384, top: 306 }],
        ['w', 'to the left, centred', { left: 196, top: 306 }],
        ['ne', 'above, from the trigger\'s left edge', { left: 300, top: 272 }],
        ['nw', 'above, from the trigger\'s right edge', { left: 280, top: 272 }],
        ['se', 'below, from the trigger\'s left edge', { left: 300, top: 340 }],
        ['sw', 'below, from the trigger\'s right edge', { left: 280, top: 340 }]
      ])('opens %s %s', async (direction, _where, position) => {
        expect(await openAt(direction, [300, 300])).toEqual(position)
      })

      test('flips above when there is no room below', async () => {
        expect(await openAt('s', [300, 560])).toEqual({ left: 290, top: 560 - 4 - 24 })
      })

      test('flips to the left when there is no room on the right', async () => {
        expect(await openAt('e', [700, 300])).toEqual({ left: 700 - 4 - 100, top: 306 })
      })

      test('keeps its own side, shifted inside, when neither side has room', async () => {
        expect(await openAt('s', [300, 12], [800, 60])).toEqual({ left: 290, top: 60 - 24 - 4 })
      })

      test('shifts inside the left edge of the window', async () => {
        expect(await openAt('s', [0, 300])).toEqual({ left: 4, top: 340 })
      })

      test('shifts inside the right edge of the window', async () => {
        expect(await openAt('s', [720, 300])).toEqual({ left: 800 - 100 - 4, top: 340 })
      })
    })

    test('opens after its delay when the pointer enters the trigger, and closes once it leaves', async () => {
      const { element } = await mount(TooltipController, withButton({ values: { delay: 'medium' } }))
      const trigger = element.querySelector('button')
      jest.useFakeTimers()

      pointer(trigger, 'pointerenter')
      jest.advanceTimersByTime(399)
      expect(isPopoverOpen(bubbleOf(element))).toBe(false)
      jest.advanceTimersByTime(1)
      expect(isPopoverOpen(bubbleOf(element))).toBe(true)

      pointer(trigger, 'pointerleave')
      jest.runAllTimers()
      expect(isPopoverOpen(bubbleOf(element))).toBe(false)
    })

    test('stays open while focused, when the pointer leaves the trigger', async () => {
      const { element } = await mount(TooltipController, withButton())
      const trigger = element.querySelector('button')
      jest.useFakeTimers()

      trigger.focus()
      pointer(trigger, 'pointerenter')
      pointer(trigger, 'pointerleave')
      jest.runAllTimers()

      expect(isPopoverOpen(bubbleOf(element))).toBe(true)
    })

    test('closes on Escape, consuming it, and leaves focus on the trigger', async () => {
      const { element } = await mount(TooltipController, withButton())
      const trigger = element.querySelector('button')
      trigger.focus()

      const escape = pressEscape()

      expect(isPopoverOpen(bubbleOf(element))).toBe(false)
      expect(escape.defaultPrevented).toBe(true)
      expect(document.activeElement).toBe(trigger)
    })

    test('closes on Escape when the pointer opened it', async () => {
      const { element } = await mount(TooltipController, withButton())
      jest.useFakeTimers()
      pointer(element.querySelector('button'), 'pointerenter')
      jest.runAllTimers()

      pressEscape()

      expect(isPopoverOpen(bubbleOf(element))).toBe(false)
    })

    test('leaves Escape alone when it is closed, so a surrounding dialog still gets it', async () => {
      await mount(TooltipController, withButton())
      const seen = jest.fn()
      document.addEventListener('keydown', seen)

      const escape = pressEscape()
      document.removeEventListener('keydown', seen)

      expect(escape.defaultPrevented).toBe(false)
      expect(seen).toHaveBeenCalled()
    })

    test('opening a second tooltip closes the first', async () => {
      const { element: first } = await mount(TooltipController, withButton())
      const { element: second } = await mount(TooltipController, withButton())
      jest.useFakeTimers()

      pointer(first.querySelector('button'), 'pointerenter')
      jest.runAllTimers()
      second.querySelector('button').focus()

      expect(isPopoverOpen(bubbleOf(first))).toBe(false)
      expect(isPopoverOpen(bubbleOf(second))).toBe(true)
    })
  })

  describe('#enterBubble', () => {
    test('keeps it open while the pointer is over the bubble', async () => {
      const { element } = await mount(TooltipController, withButton())
      const trigger = element.querySelector('button')
      const bubble = bubbleOf(element)
      jest.useFakeTimers()
      pointer(trigger, 'pointerenter')
      jest.runAllTimers()

      pointer(trigger, 'pointerleave')
      pointer(bubble, 'pointerenter')
      jest.runAllTimers()

      expect(isPopoverOpen(bubble)).toBe(true)
    })

    test('keeps it open while the pointer is over the bubble, when the trigger loses focus', async () => {
      const { element } = await mount(TooltipController, withButton())
      const trigger = element.querySelector('button')
      const bubble = bubbleOf(element)
      trigger.focus()

      pointer(bubble, 'pointerenter')
      trigger.blur()

      expect(isPopoverOpen(bubble)).toBe(true)
    })
  })

  describe('#leaveBubble', () => {
    test('closes it once the pointer leaves the bubble', async () => {
      const { element } = await mount(TooltipController, withButton())
      const trigger = element.querySelector('button')
      const bubble = bubbleOf(element)
      jest.useFakeTimers()
      pointer(trigger, 'pointerenter')
      jest.runAllTimers()
      pointer(trigger, 'pointerleave')
      pointer(bubble, 'pointerenter')

      pointer(bubble, 'pointerleave')
      jest.runAllTimers()

      expect(isPopoverOpen(bubble)).toBe(false)
    })
  })

  describe('#disconnect', () => {
    test('stops listening to the trigger', async () => {
      const { element } = await mount(TooltipController, withButton())
      const trigger = element.querySelector('button')
      const bubble = bubbleOf(element)
      element.remove()
      await Promise.resolve() // Stimulus disconnects from a MutationObserver

      jest.useFakeTimers()
      pointer(trigger, 'pointerenter')
      jest.runAllTimers()

      expect(isPopoverOpen(bubble)).toBe(false)
    })

    test('closes it when removed while open, so the next Escape goes to the page', async () => {
      const { element } = await mount(TooltipController, withButton())
      element.querySelector('button').focus()
      element.remove()
      await Promise.resolve() // Stimulus disconnects from a MutationObserver

      const escape = pressEscape()

      expect(escape.defaultPrevented).toBe(false)
    })
  })
})
