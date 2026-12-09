import { BaseComponent, html, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { ArgumentError } from '../../lib/ui_framework/errors.js'
import { Floating } from './mixins/floating.js'

/** Time between the pointer entering the trigger and the tooltip showing, by `delay`, in ms. */
const DELAYS = { short: 50, medium: 400, long: 1200 }
/** Time the pointer has to cross the gap between the trigger and the bubble before it closes, in ms. */
const HIDE_DELAY = 100
/** The least space between the bubble and the window's edges, in px. */
const WINDOW_MARGIN = 4

/** Elements a keyboard user can reach: what a tooltip opens from on keyboard focus, and where a dialog's focus can start. */
export const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), ' +
  'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** Also reached by the keyboard, though out of the Tab order: a tree's items, moved to by its arrows (a roving tabindex). */
const ROVING_ITEM = '[role="treeitem"]'

/** Where the bubble opens for each direction, from its trigger: the side, and which edges line up along it. */
const DIRECTIONS = {
  n: { side: 'above', align: 'center' },
  ne: { side: 'above', align: 'start' },
  nw: { side: 'above', align: 'end' },
  s: { side: 'below', align: 'center' },
  se: { side: 'below', align: 'start' },
  sw: { side: 'below', align: 'end' },
  e: { side: 'right', align: 'center' },
  w: { side: 'left', align: 'center' }
}

/** Where a tooltip can open, from its trigger. */
export const TOOLTIP_DIRECTIONS = Object.keys(DIRECTIONS)

/** @type {TooltipComponent | undefined} the one tooltip open on the page */
let openTooltip

/**
 * A short line of text in an ink box, next to an interactive element, shown
 * on hover and on keyboard focus, or on hover alone over text already in
 * the page (WCAG 1.4.13: hoverable, persistent, dismissible with Escape). It names icon-only controls (`type: 'label'`)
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
 * tree item (a roving tabindex). With nothing focusable around it either (a
 * list row's cut title), it opens on hover only, and only to repeat the
 * trigger's own words: screen readers read them there, and the view shows
 * them in full where the item opens. Nothing points at the bubble then.
 *
 * @example
 * Tooltip.render({
 *   values: { direction: 'n' },
 *   slots: { trigger: html`<a href=${policyUrl} target="_blank">Privacy policy</a>`, default: 'Opens in a new tab' }
 * })
 */
export class TooltipComponent extends BaseComponent {
  static {
    this.defaultTag('span', { allowed: ['span'] })
    this.classes('tw:contents')
    this.rendersOne('trigger')
    this.rendersOne('default', { required: true })
    this.target('bubble')
    this.value('type', StimulusValueTypes.String, { default: 'description', in: ['description', 'label'] })
    this.value('direction', StimulusValueTypes.String, { default: 's', in: TOOLTIP_DIRECTIONS })
    this.value('delay', StimulusValueTypes.String, { default: 'short', in: Object.keys(DELAYS) })
    Object.defineProperties(this.prototype, Object.getOwnPropertyDescriptors(Floating))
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
        this.stimulus.action('pointerleave', 'leaveBubble'),
        // the bubble is `position: fixed`, so it follows its trigger when the page or a list scrolls under it
        this.stimulus.action('resize', 'followAnchor', { target: 'window' }),
        this.stimulus.action('scroll', 'followAnchor', { target: 'window', options: ['capture', 'passive'] })
      ]
    })
    return html`${this.slots.trigger.render()}${bubble.render(this.slots.default.render())}`
  }

  /** @type {Element | undefined} the element the tooltip belongs to: hovered, and the bubble placed next to it */
  #trigger
  /** @type {Element | undefined} the element whose keyboard focus opens it: the trigger, or its closest focusable ancestor or tree item; none for hover only */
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
   * the bubble. Nothing to belong to (no `trigger` slot and no focusable
   * ancestor), or new words on a trigger nothing around takes focus, is
   * reported through Stimulus's error handler: it can only be found once
   * the element is in the page.
   */
  connect () {
    this.#trigger = this.#findTrigger()
    if (!this.#trigger) {
      this.#report('nothing to show the tooltip on; give it a trigger, a button or a link')
      return
    }
    // undefined for a trigger with nothing focusable around it: it opens on hover only
    this.#focusTarget = this.#trigger.matches(FOCUSABLE) ? this.#trigger : this.#trigger.closest(`${FOCUSABLE}, ${ROVING_ITEM}`) ?? undefined
    // keyboard users can't open it then, so it may only repeat what the trigger already shows
    if (!this.#focusTarget && !wordsOf(this.#trigger).includes(wordsOf(this.bubbleTarget))) {
      this.#report('on a trigger nothing around takes focus, a tooltip can only repeat the trigger\'s words; give it a button or a link')
      this.#trigger = undefined
      return
    }
    if (this.element.contains(this.#trigger) && this.#trigger === this.#focusTarget) this.#pointTriggerAtBubble()
    this.#trigger.addEventListener('pointerenter', this.#enterTrigger)
    this.#trigger.addEventListener('pointerleave', this.#leaveTrigger)
    this.#focusTarget?.addEventListener('focus', this.#focusTrigger)
    this.#focusTarget?.addEventListener('blur', this.#blurTrigger)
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
    document.addEventListener('keydown', this.#dismiss, true)
    this.#open = true
    openTooltip = this
    this.placeFloating()
  }

  #hide () {
    clearTimeout(this.#showTimer)
    clearTimeout(this.#hideTimer)
    this.#holds.clear()
    if (!this.#open) return
    this.bubbleTarget.hidePopover()
    document.removeEventListener('keydown', this.#dismiss, true)
    this.#open = false
    if (openTooltip === this) openTooltip = undefined
  }

  /** @returns {HTMLElement} Floating's popover: the bubble */
  get floatingElement () {
    return this.bubbleTarget
  }

  /** @returns {Element} what Floating places the bubble next to: the trigger */
  get floatingAnchor () {
    return this.#trigger
  }

  /** @returns {'above' | 'below' | 'left' | 'right'} the side of the direction */
  get floatingSide () {
    return DIRECTIONS[this.directionValue].side
  }

  /** @returns {'start' | 'center' | 'end'} which edges line up along that side, by the direction */
  get floatingAlign () {
    return DIRECTIONS[this.directionValue].align
  }

  /** @returns {number} the bubble's least distance from the window's edges */
  get floatingMargin () {
    return WINDOW_MARGIN
  }

  /** @returns {boolean} whether the bubble is open, for Floating */
  get isFloatingOpen () {
    return this.#open
  }

  /** Closes the bubble for Floating, when its trigger has left the window. */
  hideFloating () {
    this.#hide()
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

  /** @param {string} problem reported through Stimulus's error handler, naming the component */
  #report (problem) {
    this.context.handleError(new ArgumentError({ message: `${this.identifier}: ${problem}`, component: this.identifier }), 'connecting the tooltip')
  }

  /** Adds the bubble's id to the trigger's aria-labelledby or aria-describedby, keeping the ids already there. */
  #pointTriggerAtBubble () {
    const attribute = this.typeValue === 'label' ? 'aria-labelledby' : 'aria-describedby'
    const ids = (this.#trigger.getAttribute(attribute) ?? '').split(/\s+/).filter(Boolean)
    if (!ids.includes(this.bubbleTarget.id)) this.#trigger.setAttribute(attribute, [...ids, this.bubbleTarget.id].join(' '))
  }
}

/**
 * @param {Element} element
 * @returns {string} its text with runs of white space as one space, trimmed
 */
function wordsOf (element) {
  return element.textContent.replace(/\s+/g, ' ').trim()
}
