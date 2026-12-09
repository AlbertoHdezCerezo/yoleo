/** Space between the anchor and the floating element, in px. */
const GAP = 4

/** The side a floating element flips to when only that one has room. */
const OPPOSITE = { above: 'below', below: 'above', left: 'right', right: 'left' }

/**
 * Keeps a component's floating element, a popover fixed in the top layer,
 * next to its anchor: on its side, or the opposite one when only that one
 * has room, then shifted to stay inside the window. It closes once the
 * anchor has left the window, rather than stay pinned to the window's edge
 * next to something else.
 *
 * A component includes it in its `static {}` block, calls `placeFloating()` when
 * the floating element opens, and wires `followAnchor()` to `resize@window` and
 * `scroll@window:capture` (a scrolling list doesn't bubble its scroll to the
 * window). It answers, each with a getter or a method of its own:
 *
 * - `floatingElement`: the popover;
 * - `floatingAnchor`: the element it sits next to;
 * - `floatingSide`: `above`, `below`, `left` or `right`, where it opens when there is room;
 * - `floatingAlign`: `start`, `center` or `end`, which edges of the two line up along that side;
 * - `floatingMargin`: its least distance from the window's edges, in px;
 * - `isFloatingOpen`: whether it is open, so a closed one is left alone;
 * - `hideFloating()`: closes it, the component's own way.
 *
 * @example
 * static {
 *   Object.defineProperties(this.prototype, Object.getOwnPropertyDescriptors(Floating))
 * }
 * // in the template
 * stimulus: [this.stimulus.action('resize', 'followAnchor', { target: 'window' }),
 *   this.stimulus.action('scroll', 'followAnchor', { target: 'window', options: ['capture', 'passive'] })]
 */
export const Floating = {
  /**
   * Places the open floating element next to its anchor. Called when it
   * opens: the anchor has just been hovered, focused or clicked.
   */
  placeFloating () {
    if (!this.isFloatingOpen) return
    const anchor = this.floatingAnchor.getBoundingClientRect()
    const view = windowSize()
    const element = this.floatingElement
    const side = this.floatingSide
    const align = this.floatingAlign
    const margin = this.floatingMargin
    // measured in the window's corner, where it has all the room it can take
    element.style.top = '0px'
    element.style.left = '0px'
    const box = element.getBoundingClientRect()
    const fits = candidate => fitsOnItsSide(candidate, positionOn(candidate, align, anchor, box), box, view, margin)
    const chosen = fits(side) || !fits(OPPOSITE[side]) ? side : OPPOSITE[side]
    const { top, left } = positionOn(chosen, align, anchor, box)
    element.style.top = `${withinWindow(top, box.height, view.height, margin)}px`
    element.style.left = `${withinWindow(left, box.width, view.width, margin)}px`
  },

  /**
   * Keeps the open floating element next to its anchor when the window is
   * resized or scrolled, or closes it once the anchor has left the window.
   */
  followAnchor () {
    if (!this.isFloatingOpen) return
    if (inWindow(this.floatingAnchor.getBoundingClientRect(), windowSize())) this.placeFloating()
    else this.hideFloating()
  }
}

/** @returns {{ width: number, height: number }} the window's size, without its scrollbars */
function windowSize () {
  return { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight }
}

/**
 * @param {DOMRect} anchor
 * @param {{ width: number, height: number }} view the window's size
 * @returns {boolean} whether any part of the anchor is inside the window; a hidden anchor measures 0 at 0, 0 and is not
 */
function inWindow (anchor, view) {
  return anchor.bottom > 0 && anchor.right > 0 && anchor.top < view.height && anchor.left < view.width
}

/**
 * @param {'above' | 'below' | 'left' | 'right'} side
 * @param {'start' | 'center' | 'end'} align
 * @param {DOMRect} anchor
 * @param {DOMRect} box the floating element's
 * @returns {{ top: number, left: number }} where its top-left corner goes, GAP away from the anchor
 */
function positionOn (side, align, anchor, box) {
  if (side === 'above' || side === 'below') {
    const top = side === 'above' ? anchor.top - GAP - box.height : anchor.bottom + GAP
    return { top, left: aligned(align, anchor.left, anchor.width, box.width) }
  }
  const left = side === 'left' ? anchor.left - GAP - box.width : anchor.right + GAP
  return { top: aligned(align, anchor.top, anchor.height, box.height), left }
}

/**
 * @param {'start' | 'center' | 'end'} align
 * @param {number} start the anchor's left or top
 * @param {number} length the anchor's width or height
 * @param {number} size the floating element's width or height
 * @returns {number} its left or top, lined up with the anchor's start, centre or end
 */
function aligned (align, start, length, size) {
  if (align === 'start') return start
  if (align === 'end') return start + length - size
  return start + (length - size) / 2
}

/**
 * @param {'above' | 'below' | 'left' | 'right'} side
 * @param {{ top: number, left: number }} position
 * @param {DOMRect} box the floating element's
 * @param {{ width: number, height: number }} view the window's size
 * @param {number} margin
 * @returns {boolean} whether it stays inside the window on that side
 */
function fitsOnItsSide (side, { top, left }, box, view, margin) {
  return {
    above: top >= margin,
    below: top + box.height <= view.height - margin,
    left: left >= margin,
    right: left + box.width <= view.width - margin
  }[side]
}

/**
 * @param {number} start its top or left
 * @param {number} size its height or width
 * @param {number} room the window's height or width
 * @param {number} margin
 * @returns {number} the start shifted so it stays `margin` away from the window's edges
 */
function withinWindow (start, size, room, margin) {
  return Math.max(margin, Math.min(start, room - size - margin))
}
