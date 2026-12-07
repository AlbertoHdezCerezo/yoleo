import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import Button from './button_controller.js'
import Checkbox from './checkbox_controller.js'
import Menu from './menu_controller.js'
import Text from './text_controller.js'

/** Where each toolbar key moves the focus, from the index of the focused control among `count` controls. */
const MOVES = {
  ArrowRight: (index, count) => (index + 1) % count,
  ArrowLeft: (index, count) => (index - 1 + count) % count,
  Home: () => 0,
  End: (index, count) => count - 1
}

// The floating box's look, exported so BatchStatus, which takes the panel's place during a batch, shares it.

/** The layer: full width, at the bottom of the list area, centred, transparent to clicks. */
export const FLOATING_LAYER_CLASSES = 'tw:absolute tw:inset-x-0 tw:bottom-5 tw:z-10 tw:flex tw:justify-center tw:pointer-events-none'
/** The box on the layer: it catches clicks again, and stands out from the list with its edge and hard shadow. */
export const FLOATING_BOX_CLASSES = 'tw:relative tw:pointer-events-auto ' +
  'tw:bg-surface tw:text-ink tw:border tw:border-edge tw:shadow-hard tw:font-ui tw:text-sm'

/**
 * The panel that floats at the bottom centre of a list while any of its rows
 * are selected: a select-all checkbox (a dash while only some rows are
 * selected), the count, Clear, and a primary Actions button that opens a Menu
 * of the list's batch operations, upwards. The view keeps the selection; the
 * panel shows it and reports what the user asks for. Every word comes from
 * the caller.
 *
 * It is a toolbar with one Tab stop (a roving tabindex): Left and Right move
 * between its three controls and wrap, Home and End go to the ends. A status
 * region, always in the page, announces the count when it changes. When the
 * panel hides while it holds the focus, the focus goes to `returnFocusId`.
 *
 * Its element is a full-width layer at the bottom of the list's scrolling
 * area, which is `relative`; clicks pass through it to the rows.
 *
 * @example
 * SelectionPanel.render({
 *   values: {
 *     count: this.selected.size,
 *     total: this.downloads.length,
 *     countLabel: t('selected', { count: this.selected.size }),
 *     label: 'Selection',
 *     selectAllLabel: 'Select all downloads',
 *     clearLabel: 'Clear',
 *     actionsLabel: 'Actions',
 *     returnFocusId: 'downloads-select'
 *   },
 *   slots: { menu: { slots: { groups: [{ slots: { items: [{ slots: { default: 'Pause' }, actions: { select: this.boundMethodToChildComponent('pauseSelected') } }] } }] } } },
 *   actions: { selectAll: this.boundMethodToChildComponent('selectAll'), clear: this.boundMethodToChildComponent('clearSelection') }
 * })
 */
export default class SelectionPanel extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes(FLOATING_LAYER_CLASSES)

    this.value('count', StimulusValueTypes.Number, { default: 0 })
    this.value('total', StimulusValueTypes.Number, { default: 0 })
    this.value('countLabel', StimulusValueTypes.String, { default: '' })
    this.value('label', StimulusValueTypes.String)
    this.value('selectAllLabel', StimulusValueTypes.String)
    this.value('clearLabel', StimulusValueTypes.String)
    this.value('actionsLabel', StimulusValueTypes.String)
    this.value('returnFocusId', StimulusValueTypes.String)

    // Menu options without the trigger: the panel adds it
    this.rendersOne('menu', { component: Menu, required: true, completedInTemplate: true })
    this.target('toolbar')
    this.actions({ selectAll: 'yo-common--selection-panel:select-all', clear: 'yo-common--selection-panel:clear' })

    this.validates('labelsCannotBeEmpty', 'selectionMustHaveACountLabel')
  }

  /**
   * Every text the panel shows or reads out, and where the focus returns.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static labelsCannotBeEmpty ({ label, selectAllLabel, clearLabel, actionsLabel, returnFocusId }) {
    return [label, selectAllLabel, clearLabel, actionsLabel, returnFocusId].every(text => text !== '')
  }

  /**
   * The count shown and announced while anything is selected.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static selectionMustHaveACountLabel ({ count, countLabel }) {
    return count === 0 || countLabel !== ''
  }

  /**
   * The toolbar, shown while anything is selected, then the status region,
   * outside it so it is in the page before the first selection.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const shown = this.count > 0
    const toolbar = this.htmlTag('div', {
      attributes: { role: 'toolbar' },
      aria: { label: this.label },
      // "true" or "false", read by the two display classes, which exclude each other
      data: { shown: String(shown) },
      classes: `${FLOATING_BOX_CLASSES} tw:items-center tw:gap-3 tw:pl-3 tw:pr-2 tw:py-2 ` +
        'tw:data-[shown=false]:hidden tw:data-[shown=true]:inline-flex',
      stimulus: [
        this.stimulus.target('toolbar'),
        this.stimulus.action('keydown', 'moveFocus'),
        this.stimulus.action('focusin', 'trackFocus')
      ]
    })
    // the status region says it, so a screen reader moving through the panel doesn't hear it twice
    const status = this.htmlTag('span', { attributes: { role: 'status' }, classes: 'tw:sr-only' })
    return html`
      ${toolbar.render(html`
        ${Checkbox.render({
          id: `${this.id}-select-all`,
          labelVisuallyHidden: true,
          values: { checked: shown && this.count === this.total, indeterminate: shown && this.count < this.total },
          slots: { default: this.selectAllLabel },
          actions: { change: this.boundMethodToChildComponent('toggleAll') }
        })}
        ${Text.render({ font: 'ui', weight: 'semibold', tabular: true, aria: { hidden: true }, classes: 'tw:whitespace-nowrap', slots: { default: this.countLabel } })}
        ${Button.render({
          id: `${this.id}-clear`,
          variant: 'invisible',
          size: 'small',
          slots: { default: this.clearLabel },
          actions: { press: this.boundMethodToChildComponent('requestClear') }
        })}
        ${this.slots.menu.render({
          // Menu names its trigger `${id}-trigger`
          id: `${this.id}-actions`,
          values: { align: 'end' },
          slots: { button: { variant: 'primary', size: 'small', slots: { default: this.actionsLabel } } }
        })}`)}
      ${status.render(shown ? this.countLabel : nothing)}`
  }

  /** The select-all box is the Tab stop until another control is used. */
  connect () {
    this.#makeTabStop(this.#controls[0])
  }

  /** The selectAll action's own method, before the caller's: the view changes `count`. */
  selectAll () {}

  /** The clear action's own method, before the caller's: the view changes `count`. */
  clear () {}

  /**
   * Select all was ticked (from empty or from the dash) or unticked.
   *
   * @param {Event} event the change of the box's input
   */
  toggleAll (event) {
    this.dispatch(event.target.checked ? 'select-all' : 'clear')
  }

  /** Clear was pressed. */
  requestClear () {
    this.dispatch('clear')
  }

  /**
   * Left and Right move between the three controls and wrap, Home and End
   * go to the ends; the control moved to becomes the Tab stop, even where
   * the page has no focus to fire focusin. Keys inside the open menu are the
   * menu's.
   *
   * @param {KeyboardEvent} event
   */
  moveFocus (event) {
    const controls = this.#controls
    const index = controls.indexOf(event.target)
    const move = MOVES[event.key]
    if (index === -1 || !move || event.altKey || event.ctrlKey || event.metaKey) return
    event.preventDefault()
    const next = controls[move(index, controls.length)]
    this.#makeTabStop(next)
    next.focus()
  }

  /**
   * The control that takes the focus, by the keyboard or a click, becomes
   * the Tab stop, so Tab comes back to it.
   *
   * @param {FocusEvent} event
   */
  trackFocus (event) {
    if (this.#controls.includes(event.target)) this.#makeTabStop(event.target)
  }

  /**
   * Hidden while it holds the focus (after Clear, or the last row
   * unselected), the panel hands the focus to `returnFocusId`, so it is not
   * lost on the page.
   *
   * @param {number} count
   */
  countValueChanged (count) {
    if (count > 0 || !this.toolbarTarget.contains(document.activeElement)) return
    this.element.getRootNode().getElementById(this.returnFocusIdValue)?.focus()
  }

  /** @param {HTMLElement} control */
  #makeTabStop (control) {
    this.#controls.forEach(other => { other.tabIndex = other === control ? 0 : -1 })
  }

  /**
   * @returns {HTMLElement[]} select all's input, Clear and the Actions button, found by the ids the panel gave
   *   them: a search for components in the toolbar would find the box's label, and every item of the menu
   */
  get #controls () {
    const root = this.element.getRootNode()
    return [
      root.getElementById(`${this.element.id}-select-all`).querySelector('input'),
      root.getElementById(`${this.element.id}-clear`),
      root.getElementById(`${this.element.id}-actions-trigger`)
    ]
  }
}
