/**
 * @jest-environment jsdom
 */
import { jest } from '@jest/globals'
import { Floating } from '../../../../../src/lib/ui_framework/components/mixins/floating.js'

/**
 * A component that includes Floating, as Menu and Tooltip do. jsdom has no layout, so the boxes are stood in for:
 * the anchor 80×30 at (300, 300), the floating element 200×100, the window 800×600, unless a test says otherwise.
 */
class Floater {
  static {
    Object.defineProperties(this.prototype, Object.getOwnPropertyDescriptors(Floating))
  }

  hidden = false

  constructor ({ side = 'below', align = 'start', margin = 8, open = true, anchor = [300, 300, 80, 30], box = [200, 100] } = {}) {
    this.floatingElement = document.createElement('div')
    this.floatingElement.getBoundingClientRect = () => new window.DOMRect(0, 0, ...box)
    this.floatingAnchor = { getBoundingClientRect: () => new window.DOMRect(...anchor) }
    this.floatingSide = side
    this.floatingAlign = align
    this.floatingMargin = margin
    this.isFloatingOpen = open
  }

  hideFloating () {
    this.hidden = true
  }
}

const placed = (options) => {
  const floater = new Floater(options)
  floater.placeFloating()
  const { top, left } = floater.floatingElement.style
  return { top: parseFloat(top), left: parseFloat(left) }
}

beforeEach(() => {
  jest.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(800)
  jest.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(600)
})
afterEach(() => jest.restoreAllMocks())

describe('Floating', () => {
  describe('#placeFloating', () => {
    test.each([
      ['below', 'start', 'below, from the anchor\'s left edge', { top: 334, left: 300 }],
      ['below', 'end', 'below, from the anchor\'s right edge', { top: 334, left: 180 }],
      ['below', 'center', 'below, centred', { top: 334, left: 240 }],
      ['above', 'start', 'above, from the anchor\'s left edge', { top: 196, left: 300 }],
      ['right', 'center', 'to the right, centred', { top: 265, left: 384 }],
      ['left', 'start', 'to the left, from the anchor\'s top edge', { top: 300, left: 96 }]
    ])('places it %s and %s: %s, 4px away', (side, align, _where, position) => {
      expect(placed({ side, align })).toEqual(position)
    })

    test('flips to the opposite side when only that one has room', () => {
      expect(placed({ side: 'below', anchor: [300, 540, 80, 30] })).toEqual({ top: 540 - 4 - 100, left: 300 })
      expect(placed({ side: 'right', anchor: [700, 300, 80, 30] })).toEqual({ top: 300, left: 700 - 4 - 200 })
    })

    test('keeps its own side, shifted inside, when neither side has room', () => {
      expect(placed({ side: 'below', anchor: [300, 40, 80, 30], box: [200, 560] })).toEqual({ top: 600 - 560 - 8, left: 300 })
    })

    test('stays the component\'s margin inside the window\'s edges', () => {
      expect(placed({ align: 'end', anchor: [10, 300, 80, 30] })).toEqual({ top: 334, left: 8 })
      expect(placed({ align: 'end', anchor: [10, 300, 80, 30], margin: 4 })).toEqual({ top: 334, left: 4 })
      expect(placed({ anchor: [700, 300, 80, 30] })).toEqual({ top: 334, left: 800 - 200 - 8 })
    })

    test('leaves it alone while closed', () => {
      const floater = new Floater({ open: false })
      floater.placeFloating()

      expect(floater.floatingElement.hasAttribute('style')).toBe(false)
      expect(floater.hidden).toBe(false)
    })
  })

  describe('#followAnchor', () => {
    test('places it again while the anchor is in the window', () => {
      const floater = new Floater({ anchor: [300, 100, 80, 30] })
      floater.followAnchor()

      expect(floater.floatingElement.style.top).toBe('134px')
      expect(floater.hidden).toBe(false)
    })

    test.each([
      ['above', [300, -60, 80, 30]],
      ['below', [300, 620, 80, 30]],
      ['to the left of', [-100, 300, 80, 30]],
      ['to the right of', [820, 300, 80, 30]],
      ['hidden, measuring nothing,', [0, 0, 0, 0]]
    ])('closes it, the component\'s own way, once the anchor is %s the window', (_, anchor) => {
      const floater = new Floater({ anchor })
      floater.followAnchor()

      expect(floater.hidden).toBe(true)
      expect(floater.floatingElement.hasAttribute('style')).toBe(false)
    })

    test('keeps it open while part of the anchor is still in the window', () => {
      const floater = new Floater({ anchor: [300, -20, 80, 30] })
      floater.followAnchor()

      expect(floater.hidden).toBe(false)
    })

    test('leaves it alone while closed', () => {
      const floater = new Floater({ open: false, anchor: [300, -60, 80, 30] })
      floater.followAnchor()

      expect(floater.floatingElement.hasAttribute('style')).toBe(false)
      expect(floater.hidden).toBe(false)
    })
  })
})
