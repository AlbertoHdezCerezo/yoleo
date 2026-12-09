import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { ButtonComponent } from './button_component.js'
import { IconButtonComponent } from './icon_button_component.js'
import { MenuGroupComponent } from './menu_group_component.js'
import { Floating } from './mixins/floating.js'

/** The least space between the list and the window's edges, in px: the 16px in its max-width and max-height. */
const WINDOW_MARGIN = 8

const ITEM = '[role^="menuitem"]'

/** Which item opening the menu focuses, by the key that opened it from the trigger. */
const OPENING_KEYS = { ArrowDown: 'first', ArrowUp: 'last' }

/**
 * A list of actions or choices that opens from a Button or an IconButton,
 * with the keyboard of the WAI-ARIA menu button pattern: Enter, Space and
 * the arrows open it, the arrows move and wrap, Home and End, a letter jumps
 * to the next item starting with it, Escape closes it and gives focus back
 * to the trigger, Tab closes it and moves on.
 *
 * The list is a `popover="auto"` in the browser's top layer, so no
 * scrolling list or small popup clips it, kept next to its trigger by the
 * Floating mixin: below it (above without room), lined up by `align`, and
 * inside the window while it is open. The browser opens
 * and closes it (the trigger is its `popovertarget`, a click elsewhere
 * dismisses it); the menu mirrors that state in `open`.
 *
 * The groups are MenuGroup options, their items MenuItem options; a divider
 * is drawn between two groups. The caller keeps the chosen values: an
 * item's `select` runs the caller's method, which renders the menu again
 * with the new `selected` values, and the menu stays as it was.
 *
 * @example
 * Menu.render({
 *   values: { align: 'end' },
 *   slots: {
 *     iconButton: { variant: 'invisible', size: 'small', values: { label: 'More actions' }, slots: { icon: { values: { name: 'more' } } } },
 *     groups: [
 *       { slots: { items: [{ slots: { default: 'Send again' }, actions: { select: this.boundMethodToChildComponent('sendAgain') } }] } },
 *       { slots: { items: [{ variant: 'danger', slots: { default: 'Remove from the list…' }, actions: { select: this.boundMethodToChildComponent('askToRemove') } }] } }
 *     ]
 *   }
 * })
 */
export class MenuComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    // no box of its own: the trigger keeps its place in a row of buttons
    this.classes('tw:contents')
    this.rendersOne('button', { component: ButtonComponent })
    this.rendersOne('iconButton', { component: IconButtonComponent })
    this.rendersMany('groups', { component: MenuGroupComponent, required: true })
    this.value('align', StimulusValueTypes.String, { default: 'start', in: ['start', 'end'] })
    // the popover's own state, set by toggled()
    this.value('open', StimulusValueTypes.Boolean)
    this.target('list')
    // the trigger's and the items' keys both reach the menu's element
    this.actions({ navigate: 'keydown' })
    this.validates('mustHaveExactlyOneTrigger')
    Object.defineProperties(this.prototype, Object.getOwnPropertyDescriptors(Floating))
  }

  /** @type {'first' | 'last'} the item the menu focuses when it opens */
  #focusOnOpen = 'first'

  /**
   * A button with words or an icon button, never both.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static mustHaveExactlyOneTrigger ({ slots }) {
    return slots.button.hasContent !== slots.iconButton.hasContent
  }

  /**
   * The trigger, pointing at the list, then the list with its groups.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const triggerId = `${this.id}-trigger`
    const listId = `${this.id}-list`
    const list = this.htmlTag('div', {
      id: listId,
      attributes: { role: 'menu', popover: 'auto' },
      // named by the trigger's name source: a Button's own words, an IconButton's label tooltip bubble
      aria: { labelledby: this.slots.iconButton.hasContent ? `${triggerId}-tooltip-bubble` : triggerId },
      // The browser hides a closed popover with display: none; `open:` (:popover-open) keeps it so.
      // Fixed in the top layer by the browser; Floating sets its top and left. At most the window less
      // WINDOW_MARGIN on each side, scrolling when a long menu needs more.
      classes: 'tw:open:flex tw:flex-col tw:min-w-60 tw:max-w-[calc(100vw-16px)] tw:max-h-[calc(100vh-16px)] tw:overflow-y-auto ' +
        'tw:m-0 tw:inset-auto tw:p-0 tw:bg-surface tw:text-ink tw:border tw:border-edge tw:shadow-hard tw:font-ui',
      stimulus: [
        this.stimulus.target('list'),
        this.stimulus.action('toggle', 'toggled'),
        this.stimulus.action('yo-common--menu-item:close', 'close'),
        this.stimulus.action('resize', 'followAnchor', { target: 'window' }),
        // scrolling inside a list doesn't bubble to the window: listened to on the way down
        this.stimulus.action('scroll', 'followAnchor', { target: 'window', options: ['capture', 'passive'] })
      ]
    })
    const divider = html`<hr class="tw:m-0 tw:border-0 tw:border-t tw:border-line">`
    return html`
      ${MenuComponent.trigger(this.slots, {
        id: triggerId,
        attributes: { popovertarget: listId },
        aria: { haspopup: 'menu', expanded: this.open, controls: listId }
      })}
      ${list.render(this.slots.groups.map((group, index) => html`${index > 0 ? divider : nothing}${group.render()}`))}`
  }

  /**
   * The filled trigger slot rendered again with the menu's options on top
   * of the caller's, and the chevron on a Button.
   *
   * @param {Record<string, import('../../lib/ui_framework/component/slots/component_slot.js').ComponentSlot>} slots
   * @param {import('../../lib/ui_framework/component/render_arguments.js').PassedRenderArguments} options
   * @returns {import('lit-html').TemplateResult}
   */
  static trigger ({ button, iconButton }, options) {
    return button.hasContent ? button.render({ ...options, trailingAction: true }) : iconButton.render(options)
  }

  /**
   * The navigate action's own method, before the caller's. On the closed
   * trigger, Down and Up open the menu on its first or last item. On an
   * item, Down and Up move and wrap, Home and End go to the ends, a letter
   * goes to the next item starting with it, Escape closes the menu and Tab
   * closes it and moves on. Enter and Space click the focused button.
   *
   * @param {KeyboardEvent} event
   */
  navigate (event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (this.#trigger.contains(event.target)) this.#openFrom(event)
    else if (event.target.matches(ITEM)) this.#moveFrom(event)
  }

  /**
   * The popover opened or closed: the menu follows. Opened, it is placed
   * next to its trigger and focuses its first item (or its last, opened with
   * Up). Closed with focus lost on the page (a click on a divider, then the
   * browser's own Escape; its trigger scrolled away), it gives focus back to
   * the trigger.
   *
   * @param {ToggleEvent} event
   */
  toggled (event) {
    this.openValue = event.newState === 'open'
    if (!this.openValue) {
      // without scrolling: a menu closed because its trigger scrolled away leaves the page where it is
      if (document.activeElement === document.body) this.#trigger.focus({ preventScroll: true })
      return
    }
    this.placeFloating()
    this.#focus(this.#focusOnOpen)
    this.#focusOnOpen = 'first'
  }

  /**
   * Closes the menu with focus on its trigger: an item was chosen, or Escape
   * or Tab pressed. The trigger is focused first, so the browser leaves focus
   * there, and the caller's method that runs next (opening a dialog) starts
   * from it.
   */
  close () {
    this.#trigger.focus()
    this.listTarget.hidePopover()
  }

  /** @returns {HTMLElement} Floating's popover: the list */
  get floatingElement () {
    return this.listTarget
  }

  /** @returns {HTMLElement} what Floating places the list next to: the trigger */
  get floatingAnchor () {
    return this.#trigger
  }

  /** @returns {'below'} where Floating opens the list when there is room */
  get floatingSide () {
    return 'below'
  }

  /** @returns {'start' | 'end'} which of the trigger's edges the list lines up with */
  get floatingAlign () {
    return this.alignValue
  }

  /** @returns {number} the list's least distance from the window's edges */
  get floatingMargin () {
    return WINDOW_MARGIN
  }

  /** @returns {boolean} whether the list is open, for Floating */
  get isFloatingOpen () {
    return this.openValue
  }

  /** Closes the list for Floating, when its trigger has left the window. */
  hideFloating () {
    this.listTarget.hidePopover()
  }

  /**
   * Opens the menu from the trigger with Down or Up, as a click does, so the
   * browser knows the trigger opened it.
   *
   * @param {KeyboardEvent} event
   */
  #openFrom (event) {
    const which = OPENING_KEYS[event.key]
    if (!which) return
    event.preventDefault()
    if (this.openValue) {
      this.#focus(which)
      return
    }
    this.#focusOnOpen = which
    this.#trigger.click()
  }

  /** @param {KeyboardEvent} event a key on an item */
  #moveFrom (event) {
    const items = this.#items
    const index = items.indexOf(event.target)
    const next = {
      ArrowDown: () => items[(index + 1) % items.length],
      ArrowUp: () => items.at(index - 1),
      Home: () => items[0],
      End: () => items.at(-1)
    }[event.key]
    if (next) {
      event.preventDefault()
      next().focus()
    } else if (event.key === 'Escape') {
      // the menu only: a dialog around it stays open
      event.preventDefault()
      event.stopPropagation()
      this.close()
    } else if (event.key === 'Tab') {
      // the browser then moves on from the trigger
      this.close()
    } else if (event.key.length === 1 && event.key !== ' ') {
      event.preventDefault()
      this.#typeAhead(event.key, items, index)
    }
  }

  /**
   * Focuses the next item whose label starts with the letter, wrapping
   * round, so typing it again cycles through them.
   *
   * @param {string} letter
   * @param {HTMLElement[]} items
   * @param {number} index the focused item's
   */
  #typeAhead (letter, items, index) {
    const inOrder = [...items.slice(index + 1), ...items.slice(0, index + 1)]
    inOrder.find(item => startsWith(labelOf(item), letter))?.focus()
  }

  /** @param {'first' | 'last'} which */
  #focus (which) {
    const items = this.#items
    ;(which === 'first' ? items[0] : items.at(-1))?.focus()
  }

  /** @returns {HTMLElement} the trigger, the list's popovertarget */
  get #trigger () {
    return this.element.querySelector(':scope > [popovertarget]')
  }

  /** @returns {HTMLElement[]} the items in order */
  get #items () {
    return [...this.listTarget.querySelectorAll(ITEM)]
  }
}

/**
 * @param {HTMLElement} item
 * @returns {string} the item's label, without its description or count
 */
function labelOf (item) {
  // the item's own document or shadow root: a menu can sit in the link widget's
  return item.getRootNode().getElementById(`${item.id}-label`)?.textContent.trim() ?? ''
}

/**
 * @param {string} label
 * @param {string} letter
 * @returns {boolean} whether the label starts with the letter, ignoring case and accents
 */
function startsWith (label, letter) {
  return label.slice(0, 1).localeCompare(letter, undefined, { sensitivity: 'base' }) === 0
}
