import { BaseComponent, html, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { ArgumentError } from '../../lib/ui_framework/errors.js'

/** Time between the pointer entering the trigger and the tooltip showing, by `delay`, in ms. */
const DELAYS = { short: 50, medium: 400, long: 1200 }
/** Time the pointer has to cross the gap between the trigger and the bubble before it closes, in ms. */
const HIDE_DELAY = 100
/** Space between the trigger and the bubble, and between the bubble and the viewport's edges, in px. */
const GAP = 4

/** Elements a keyboard user can reach: the only ones a tooltip can belong to, and where a dialog's focus can start. */
export const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), ' +
  'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** Also reached by the keyboard, though out of the Tab order: a tree's items, moved to by its arrows (a roving tabindex). */
const ROVING_ITEM = '[role="treeitem"]'

/** Where the bubble's top-left corner goes for each direction, from the trigger's box and its own. */
const POSITIONS = {
  n: (trigger, bubble) => ({ top: above(trigger, bubble), left: centredLeft(trigger, bubble) }),
  ne: (trigger, bubble) => ({ top: above(trigger, bubble), left: trigger.left }),
  nw: (trigger, bubble) => ({ top: above(trigger, bubble), left: trigger.right - bubble.width }),
  s: (trigger, bubble) => ({ top: trigger.bottom + GAP, left: centredLeft(trigger, bubble) }),
  se: (trigger, bubble) => ({ top: trigger.bottom + GAP, left: trigger.left }),
  sw: (trigger, bubble) => ({ top: trigger.bottom + GAP, left: trigger.right - bubble.width }),
  e: (trigger, bubble) => ({ top: centredTop(trigger, bubble), left: trigger.right + GAP }),
  w: (trigger, bubble) => ({ top: centredTop(trigger, bubble), left: trigger.left - GAP - bubble.width })
}

/** Where a tooltip can open, from its trigger. */
export const TOOLTIP_DIRECTIONS = Object.keys(POSITIONS)

/** The direction a tooltip flips to when its own has no room in the viewport. */
const OPPOSITE = { n: 's', ne: 'se', nw: 'sw', s: 'n', se: 'ne', sw: 'nw', e: 'w', w: 'e' }

/** @type {Tooltip | undefined} the one tooltip open on the page */
let openTooltip

/**
 * A short line of text in an ink box, next to an interactive element, shown
 * on hover and on keyboard focus (WCAG 1.4.13: hoverable, persistent,
 * dismissible with Escape). It names icon-only controls (`type: 'label'`)
 * or adds a description to a named one.
 *
 * Its element takes no space (`display: contents`): it holds the trigger,
 * when the caller gives one, and the bubble, a `popover` opened in the top
 * layer so no clipping container hides it. Without a `trigger` slot, inside
 * a component's `tooltip` slot, the trigger is the closest focusable
 * ancestor, and that component points its ARIA at `<tooltip id>-bubble`.
 *
 * A trigger that can't take focus itself (a tree row's cut name) opens on
 * hover over it and on keyboard focus of its closest focusable ancestor or
 * tree item (a roving tabindex). Nothing points at the bubble then: its
 * words must already be in that ancestor's accessible name.
 *
 * @example
 * Tooltip.render({
 *   values: { direction: 'n' },
 *   slots: { trigger: html`<a href=${policyUrl} target="_blank">Privacy policy</a>`, default: 'Opens in a new tab' }
 * })
 */
export default class Tooltip extends BaseComponent {
  static {
    this.defaultTag('span', { allowed: ['span'] })
    this.classes('tw:contents')
    this.rendersOne('trigger')
    this.rendersOne('default', { required: true })
    this.target('bubble')
    this.value('type', StimulusValueTypes.String, { default: 'description', in: ['description', 'label'] })
    this.value('direction', StimulusValueTypes.String, { default: 's', in: TOOLTIP_DIRECTIONS })
    this.value('delay', StimulusValueTypes.String, { default: 'short', in: Object.keys(DELAYS) })
  }

  static template () {
    const bubble = this.htmlTag('span', {
      id: `${this.id}-bubble`,
      attributes: { role: 'tooltip', popover: 'manual' },
      // its words reach screen readers once, through the trigger's aria-describedby or aria-labelledby
      aria: { hidden: true },
      // No display class: one would show the popover while it is closed. Open, `position: fixed` makes it a block.
      // default cursor: it sits inside its trigger's element, whose pointer it would inherit, though a click does nothing
      classes: 'tw:m-0 tw:px-2 tw:py-1 tw:max-w-60 tw:bg-ink tw:text-on-ink tw:border-0 tw:cursor-default ' +
        'tw:font-ui tw:text-xs tw:font-medium tw:leading-4 tw:text-left tw:whitespace-normal',
      stimulus: [
        this.stimulus.target('bubble'),
        this.stimulus.action('pointerenter', 'enterBubble'),
        this.stimulus.action('pointerleave', 'leaveBubble')
      ]
    })
    return html`${this.slots.trigger}${bubble.render(this.slots.default)}`
  }

  /** @type {Element | undefined} the element the tooltip belongs to: hovered, and the bubble placed next to it */
  #trigger
  /** @type {Element | undefined} the element whose keyboard focus opens it: the trigger, or its closest focusable ancestor or tree item */
  #focusTarget
  /** @type {Set<'trigger' | 'bubble' | 'focus'>} what keeps it open: the pointer over the trigger or the bubble, keyboard focus */
  #holds = new Set()
  #open = false
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  #showTimer
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  #hideTimer

  /**
   * Finds the trigger and listens to it: the one place a component listens
   * to another element, since the trigger can't declare actions for it.
   * With a focusable `trigger` slot, it also points the trigger's ARIA at
   * the bubble. Nothing focusable to belong to is reported through
   * Stimulus's error handler: it can only be found once the element is in
   * the page.
   */
  connect () {
    this.#trigger = this.#findTrigger()
    this.#focusTarget = this.#trigger?.matches(FOCUSABLE) ? this.#trigger : this.#trigger?.closest(`${FOCUSABLE}, ${ROVING_ITEM}`)
    if (!this.#focusTarget) {
      this.context.handleError(new ArgumentError({
        message: `${this.identifier}: nothing focusable to show the tooltip on; give it a button or a link`,
        component: this.identifier
      }), 'connecting the tooltip')
      return
    }
    if (this.element.contains(this.#trigger) && this.#trigger === this.#focusTarget) this.#pointTriggerAtBubble()
    this.#trigger.addEventListener('pointerenter', this.#enterTrigger)
    this.#trigger.addEventListener('pointerleave', this.#leaveTrigger)
    this.#focusTarget.addEventListener('focus', this.#focusTrigger)
    this.#focusTarget.addEventListener('blur', this.#blurTrigger)
  }

  disconnect () {
    this.#hide()
    this.#trigger?.removeEventListener('pointerenter', this.#enterTrigger)
    this.#trigger?.removeEventListener('pointerleave', this.#leaveTrigger)
    this.#focusTarget?.removeEventListener('focus', this.#focusTrigger)
    this.#focusTarget?.removeEventListener('blur', this.#blurTrigger)
    this.#trigger = undefined
    this.#focusTarget = undefined
  }

  /** The pointer is over the bubble: it stays open, so its words can be read with a magnifier (WCAG 1.4.13). */
  enterBubble () {
    this.#holds.add('bubble')
    clearTimeout(this.#hideTimer)
  }

  /** The pointer left the bubble: it closes unless the pointer goes back to the trigger. */
  leaveBubble () {
    this.#holds.delete('bubble')
    this.#hideSoon()
  }

  #enterTrigger = () => {
    this.#holds.add('trigger')
    clearTimeout(this.#hideTimer)
    clearTimeout(this.#showTimer)
    this.#showTimer = setTimeout(() => this.#show(), DELAYS[this.delayValue])
  }

  #leaveTrigger = () => {
    this.#holds.delete('trigger')
    clearTimeout(this.#showTimer)
    this.#hideSoon()
  }

  // Keyboard focus only: a click focuses the trigger too, and shouldn't pop it up.
  #focusTrigger = () => {
    if (!this.#focusTarget.matches(':focus-visible')) return
    this.#holds.add('focus')
    this.#show()
  }

  #blurTrigger = () => {
    this.#holds.delete('focus')
    if (this.#holds.size === 0) this.#hide()
  }

  // Listened to on the document while open, first of all (capture), so Escape closes the tooltip shown by hover
  // too, and a surrounding dialog only closes on the next Escape.
  #dismiss = (event) => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    this.#hide()
  }

  // Listened to on the document while open: the bubble is `position: fixed`, so it follows its trigger when
  // the page or a list scrolls under it, and closes once the trigger leaves the viewport, rather than stay
  // pinned to its edge next to another control.
  #follow = () => {
    if (inViewport(this.#trigger)) place(this.bubbleTarget, this.#trigger, this.directionValue)
    else this.#hide()
  }

  /** Closes it after HIDE_DELAY, unless the pointer reaches the bubble or the trigger first. */
  #hideSoon () {
    clearTimeout(this.#hideTimer)
    this.#hideTimer = setTimeout(() => {
      if (this.#holds.size === 0) this.#hide()
    }, HIDE_DELAY)
  }

  #show () {
    if (this.#open) return
    openTooltip?.#hide()
    this.bubbleTarget.showPopover()
    place(this.bubbleTarget, this.#trigger, this.directionValue)
    document.addEventListener('keydown', this.#dismiss, true)
    document.addEventListener('scroll', this.#follow, { capture: true, passive: true })
    this.#open = true
    openTooltip = this
  }

  #hide () {
    clearTimeout(this.#showTimer)
    clearTimeout(this.#hideTimer)
    this.#holds.clear()
    if (!this.#open) return
    this.bubbleTarget.hidePopover()
    document.removeEventListener('keydown', this.#dismiss, true)
    document.removeEventListener('scroll', this.#follow, true)
    this.#open = false
    if (openTooltip === this) openTooltip = undefined
  }

  /**
   * @returns {Element | undefined} the first focusable element of the `trigger` slot, or its first element when
   *   none can take focus; without a `trigger` slot, the closest focusable ancestor
   */
  #findTrigger () {
    const slotted = [...this.element.children].filter(child => child !== this.bubbleTarget)
    if (slotted.length === 0) return this.element.parentElement?.closest(FOCUSABLE) ?? undefined
    return slotted.map(child => (child.matches(FOCUSABLE) ? child : child.querySelector(FOCUSABLE))).find(Boolean) ?? slotted[0]
  }

  /** Adds the bubble's id to the trigger's aria-labelledby or aria-describedby, keeping the ids already there. */
  #pointTriggerAtBubble () {
    const attribute = this.typeValue === 'label' ? 'aria-labelledby' : 'aria-describedby'
    const ids = (this.#trigger.getAttribute(attribute) ?? '').split(/\s+/).filter(Boolean)
    if (!ids.includes(this.bubbleTarget.id)) this.#trigger.setAttribute(attribute, [...ids, this.bubbleTarget.id].join(' '))
  }
}

/**
 * Puts the open bubble next to the trigger, in its direction, or the
 * opposite one when only that one has room in the viewport, then shifts it inside
 * the viewport. The bubble is `position: fixed` in the top layer, so its
 * coordinates are the viewport's.
 *
 * @param {HTMLElement} bubble
 * @param {Element} trigger
 * @param {keyof typeof POSITIONS} direction
 */
function place (bubble, trigger, direction) {
  // measured in the viewport's corner, where it has all the room it can take
  bubble.style.top = '0px'
  bubble.style.left = '0px'
  const box = bubble.getBoundingClientRect()
  const anchor = trigger.getBoundingClientRect()
  const viewport = viewportSize()
  const fits = side => fitsOnItsSide(side, POSITIONS[side](anchor, box), box, viewport)
  const side = fits(direction) || !fits(OPPOSITE[direction]) ? direction : OPPOSITE[direction]
  const { top, left } = POSITIONS[side](anchor, box)
  bubble.style.top = `${withinViewport(top, box.height, viewport.height)}px`
  bubble.style.left = `${withinViewport(left, box.width, viewport.width)}px`
}

/**
 * @param {Element} element
 * @returns {boolean} whether any part of the element is inside the viewport
 */
function inViewport (element) {
  const { top, right, bottom, left } = element.getBoundingClientRect()
  const { width, height } = viewportSize()
  return bottom > 0 && right > 0 && top < height && left < width
}

/** @returns {{ width: number, height: number }} the viewport's size, without its scrollbars */
function viewportSize () {
  return { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight }
}

/**
 * @param {string} direction
 * @param {{ top: number, left: number }} position
 * @param {DOMRect} box the bubble's
 * @param {{ width: number, height: number }} viewport
 * @returns {boolean} whether the bubble stays inside the viewport on the side its direction opens to
 */
function fitsOnItsSide (direction, { top, left }, box, viewport) {
  const fits = {
    n: top >= GAP,
    s: top + box.height <= viewport.height - GAP,
    e: left + box.width <= viewport.width - GAP,
    w: left >= GAP
  }
  return fits[direction[0]]
}

/**
 * @param {number} start the bubble's top or left
 * @param {number} size the bubble's height or width
 * @param {number} room the viewport's height or width
 * @returns {number} the start shifted so the bubble stays GAP away from the viewport's edges
 */
function withinViewport (start, size, room) {
  return Math.max(GAP, Math.min(start, room - size - GAP))
}

function above (trigger, bubble) {
  return trigger.top - GAP - bubble.height
}

function centredLeft (trigger, bubble) {
  return trigger.left + (trigger.width - bubble.width) / 2
}

function centredTop (trigger, bubble) {
  return trigger.top + (trigger.height - bubble.height) / 2
}
