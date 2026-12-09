import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { ButtonController } from './button_controller.js'
import { CheckboxController } from './checkbox_controller.js'
import { MenuController } from './menu_controller.js'
import { TextController } from './text_controller.js'

/** Where each toolbar key moves the focus, from the index of the focused control among `count` controls. */
const MOVES = {
  ArrowRight: (index, count) => (index + 1) % count,
  ArrowLeft: (index, count) => (index - 1 + count) % count,
  Home: () => 0,
  End: (index, count) => count - 1
}

/** Every text the panel shows or reads out, and where the focus returns: none can be empty. */
const LABELS = ['label', 'selectAllLabel', 'cancelLabel', 'actionsLabel', 'actionsHint', 'startLabel', 'cancelledLabel', 'returnFocusId']

// The floating box's look, exported so BatchStatus, which takes the panel's place during a batch, shares it.

/** The layer: full width, at the bottom of the list area, centred, transparent to clicks. */
export const FLOATING_LAYER_CLASSES = 'tw:absolute tw:inset-x-0 tw:bottom-5 tw:z-10 tw:flex tw:justify-center tw:pointer-events-none'
/** The box on the layer: it catches clicks again, and stands out from the list with its edge and hard shadow. */
export const FLOATING_BOX_CLASSES = 'tw:relative tw:pointer-events-auto ' +
  'tw:bg-surface tw:text-ink tw:border tw:border-edge tw:shadow-hard tw:font-ui tw:text-sm'

/**
 * The panel that floats at the bottom centre of a list for as long as the
 * list is `selecting` (select mode), from "0 selected": a select-all
 * checkbox (a dash while only some rows are selected), the count, Cancel,
 * and a primary Actions button that opens a Menu of the list's batch
 * operations, upwards. Actions is inactive while nothing is ticked, and its
 * tooltip says why (`actionsHint`). The view keeps the selection and select
 * mode; the panel shows them and reports what the user asks for: Cancel
 * ends select mode, unticking Select all clears the selection. Every word
 * comes from the caller.
 *
 * It is a toolbar with one Tab stop (a roving tabindex): Left and Right move
 * between its three controls and wrap, Home and End go to the ends. A status
 * region, always in the page, says `startLabel` and the count when select
 * mode starts, then the count when it changes; a second one says
 * `cancelledLabel` when select mode ends with the panel still there. When a
 * batch ends select mode, the view renders BatchStatus in the panel's place,
 * so nothing is said here. When the panel hides while it holds the focus,
 * the focus goes to `returnFocusId`: the ListCountBar's button.
 *
 * Its element is a full-width layer at the bottom of the list's scrolling
 * area, which is `relative`; clicks pass through it to the rows.
 *
 * @example
 * SelectionPanel.render({
 *   values: {
 *     selecting: this.selecting,
 *     count: this.selected.size,
 *     total: this.downloads.length,
 *     countLabel: t('selected', { count: this.selected.size }),
 *     label: 'Selection',
 *     selectAllLabel: 'Select all downloads',
 *     cancelLabel: 'Cancel',
 *     actionsLabel: 'Actions',
 *     actionsHint: 'Tick at least one download',
 *     startLabel: 'Selecting downloads.',
 *     cancelledLabel: 'Selection cancelled.',
 *     returnFocusId: 'downloads-count-button'
 *   },
 *   slots: { menu: { slots: { groups: [{ slots: { items: [{ slots: { default: 'Pause' }, actions: { select: this.boundMethodToChildComponent('pauseSelected') } }] } }] } } },
 *   actions: {
 *     selectAll: this.boundMethodToChildComponent('selectAll'),
 *     clear: this.boundMethodToChildComponent('clearSelection'),
 *     cancel: this.boundMethodToChildComponent('stopSelecting')
 *   }
 * })
 */
export class SelectionPanelController extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes(FLOATING_LAYER_CLASSES)

    // a value, not a variant: its change is what says "Selection cancelled." and returns the focus
    this.value('selecting', StimulusValueTypes.Boolean, { default: false })
    this.value('count', StimulusValueTypes.Number, { default: 0 })
    this.value('total', StimulusValueTypes.Number, { default: 0 })
    this.value('countLabel', StimulusValueTypes.String, { default: '' })
    this.value('label', StimulusValueTypes.String)
    this.value('selectAllLabel', StimulusValueTypes.String)
    this.value('cancelLabel', StimulusValueTypes.String)
    this.value('actionsLabel', StimulusValueTypes.String)
    this.value('actionsHint', StimulusValueTypes.String)
    this.value('startLabel', StimulusValueTypes.String)
    this.value('cancelledLabel', StimulusValueTypes.String)
    this.value('returnFocusId', StimulusValueTypes.String)
    // set by the panel itself, never passed: whether select mode has just ended, so the status region says so
    this.value('cancelled', StimulusValueTypes.Boolean, { default: false })

    // Menu options without the trigger: the panel adds it
    this.rendersOne('menu', { component: MenuController, required: true, completedInTemplate: true })
    this.target('toolbar')
    this.actions({
      selectAll: 'yo-common--selection-panel:select-all',
      clear: 'yo-common--selection-panel:clear',
      cancel: 'yo-common--selection-panel:cancel'
    })

    this.validates('labelsCannotBeEmpty', 'selectingNeedsACountLabel')
  }

  /**
   * Every text the panel shows or reads out, and where the focus returns.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static labelsCannotBeEmpty (renderArguments) {
    return LABELS.every(name => renderArguments[name] !== '')
  }

  /**
   * The count shown and announced for as long as select mode lasts, "0
   * selected" included.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static selectingNeedsACountLabel ({ selecting, countLabel }) {
    return !selecting || countLabel !== ''
  }

  /**
   * The toolbar, shown in select mode, then the status regions, outside it
   * so they are in the page before select mode starts.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const shown = this.selecting
    const nothingSelected = this.count === 0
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
    const cancelled = this.htmlTag('span', { attributes: { role: 'status' }, classes: 'tw:sr-only' })
    const announcement = nothingSelected ? `${this.startLabel} ${this.countLabel}` : this.countLabel
    return html`
      ${toolbar.render(html`
        ${CheckboxController.render({
          id: `${this.id}-select-all`,
          labelVisuallyHidden: true,
          values: { checked: !nothingSelected && this.count === this.total, indeterminate: !nothingSelected && this.count < this.total },
          slots: { default: this.selectAllLabel },
          actions: { change: this.boundMethodToChildComponent('toggleAll') }
        })}
        ${TextController.render({ font: 'ui', weight: 'semibold', tabular: true, aria: { hidden: true }, classes: 'tw:whitespace-nowrap', slots: { default: this.countLabel } })}
        ${ButtonController.render({
          id: `${this.id}-cancel`,
          variant: 'invisible',
          size: 'small',
          slots: { default: this.cancelLabel },
          actions: { press: this.boundMethodToChildComponent('requestCancel') }
        })}
        ${this.slots.menu.render({
          // Menu names its trigger `${id}-trigger`; an inactive trigger stops the click, so the menu doesn't open
          id: `${this.id}-actions`,
          values: { align: 'end' },
          slots: {
            button: {
              variant: 'primary',
              size: 'small',
              inactive: nothingSelected,
              slots: {
                default: this.actionsLabel,
                tooltip: nothingSelected ? { values: { direction: 'n' }, slots: { default: this.actionsHint } } : undefined
              }
            }
          }
        })}`)}
      ${status.render(shown ? announcement : nothing)}
      ${cancelled.render(this.cancelled ? this.cancelledLabel : nothing)}`
  }

  /** The select-all box is the Tab stop until another control is used. */
  connect () {
    this.#makeTabStop(this.#controls[0])
  }

  /** The selectAll action's own method, before the caller's: the view changes `count`. */
  selectAll () {}

  /** The clear action's own method, before the caller's: the view changes `count`. */
  clear () {}

  /** The cancel action's own method, before the caller's: the view ends select mode. */
  cancel () {}

  /**
   * Select all was ticked (from empty or from the dash) or unticked.
   *
   * @param {Event} event the change of the box's input
   */
  toggleAll (event) {
    this.dispatch(event.target.checked ? 'select-all' : 'clear')
  }

  /** Cancel was pressed. */
  requestCancel () {
    this.dispatch('cancel')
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
   * Select mode started: the last "Selection cancelled." goes, so it isn't
   * read again. Select mode ended: it is said, and the panel, hidden while
   * it holds the focus (after Cancel), hands the focus to `returnFocusId`,
   * so it is not lost on the page. Nothing happens when the panel first
   * connects, whatever it shows.
   *
   * @param {boolean} selecting
   * @param {boolean | undefined} previous on connect, the default (false) or undefined
   */
  selectingValueChanged (selecting, previous) {
    // On connect Stimulus passes the default as previous: select mode only ends when it was on.
    if (selecting === Boolean(previous)) return
    this.cancelledValue = !selecting
    if (selecting || !this.toolbarTarget.contains(document.activeElement)) return
    this.element.getRootNode().getElementById(this.returnFocusIdValue)?.focus()
  }

  /** @param {HTMLElement} control */
  #makeTabStop (control) {
    this.#controls.forEach(other => { other.tabIndex = other === control ? 0 : -1 })
  }

  /**
   * @returns {HTMLElement[]} select all's input, Cancel and the Actions button, found by the ids the panel gave
   *   them: a search for components in the toolbar would find the box's label, and every item of the menu
   */
  get #controls () {
    const root = this.element.getRootNode()
    return [
      root.getElementById(`${this.element.id}-select-all`).querySelector('input'),
      root.getElementById(`${this.element.id}-cancel`),
      root.getElementById(`${this.element.id}-actions-trigger`)
    ]
  }
}
