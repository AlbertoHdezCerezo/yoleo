import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import Checkbox from './checkbox_controller.js'
import Icon from './icon_controller.js'
import IconButton from './icon_button_controller.js'
import ListItemDescription from './list_item_description_controller.js'
import Menu from './menu_controller.js'
import Text from './text_controller.js'
import Tooltip from './tooltip_controller.js'

/** A leading or trailing visual: muted, lined up with the title's first line. */
const VISUAL_HOLDER = 'tw:flex tw:shrink-0 tw:mt-1 tw:text-ink-muted'

/**
 * Above an interactive row's stretched title button: the checkbox, the trailing buttons and the extra stay clickable
 * on their own, and the pointer reaches the title itself, the cut title's tooltip trigger.
 */
const ABOVE_THE_ROW = 'tw:relative tw:z-10'

/**
 * One row of a List: the shared grammar of the Downloads, Documents,
 * Notices and Configurations lists. A leading icon or a cover; a title in
 * Literata, cut after two lines; lines of description on a 16px icon grid;
 * room under them for a progress bar or one action; small icon buttons on
 * the title's line, with a thin line before the ⋯ menu; a muted trailing
 * visual; and a selection checkbox, shown on hover, on keyboard focus
 * inside the row and while its List is `selecting`.
 *
 * States: on white (`prominent`: a running download, an unread notice),
 * `selected` (sunk fill), `current` (the open row: sunk fill and an ink bar)
 * and unread (`marker`: a bold title, a small ink square and a word for
 * screen readers). An `interactive` row opens something as a whole: its
 * title is a button stretched over the row, under the checkbox, the
 * trailing buttons and `extra`.
 *
 * A cut title shows in full in a Tooltip on hover and, in interactive rows,
 * on keyboard focus of the title button; screen readers already read it in
 * full. Every word comes from the caller, translated.
 *
 * @example
 * // in a List's items
 * {
 *   id: `download-${download.id}`,
 *   prominent: download.running,
 *   selected: this.selectedIds.includes(download.id),
 *   values: { selectLabel: `Select ${download.title}` },
 *   slots: {
 *     default: download.title,
 *     descriptions: [{ slots: { icon: { values: { name: 'link' } }, default: download.shortLink } }],
 *     trailingActions: [{ values: { label: 'Pause' }, slots: { icon: { values: { name: 'pause' } } }, actions: { press: this.boundMethodToChildComponent('pause') } }]
 *   },
 *   actions: { select: this.boundMethodToChildComponent('toggle') }   // event.detail.selected
 * }
 *
 * @example
 * // a row that opens in place
 * {
 *   values: { interactive: true, expandable: true, expanded: false },
 *   slots: { default: 'arxiv.org', leadingVisual: { values: { name: 'globe' } }, trailingVisual: { values: { name: 'chevron-right' } } },
 *   actions: { open: this.boundMethodToChildComponent('edit') }
 * }
 */
export default class ListItem extends BaseComponent {
  static {
    this.defaultTag('li', { allowed: ['li'] })
    this.classes('tw:group/item tw:relative tw:border-b tw:border-line tw:text-ink')
    this.variants('prominent', { false: '', true: 'tw:bg-surface' }, { default: false })
    // the sunk fill wins over prominent's plain one; selected's excludes current, so the two never apply together
    this.variants('selected', { false: '', true: 'tw:data-[selected=true]:not-data-[current=true]:bg-sunk' }, { default: false })
    this.variants('current', { false: '', true: 'tw:data-[current=true]:bg-sunk' }, { default: false })

    this.value('marker', StimulusValueTypes.String, { default: '' })
    this.value('selectLabel', StimulusValueTypes.String, { default: '' })
    this.value('interactive', StimulusValueTypes.Boolean, { default: false })
    this.value('expandable', StimulusValueTypes.Boolean, { default: false })
    this.value('expanded', StimulusValueTypes.Boolean, { default: false })
    // set by the row itself: whether its title is cut, measured in the page
    this.value('truncated', StimulusValueTypes.Boolean, { default: false })

    this.aria({ current: ({ current }) => current || null })

    this.rendersOne('default', { required: true })
    this.rendersOne('leadingVisual', { component: Icon })
    this.rendersOne('thumbnail')
    this.rendersMany('descriptions', { component: ListItemDescription })
    this.rendersMany('trailingActions', { component: IconButton })
    this.rendersOne('trailingMenu', { component: Menu })
    this.rendersOne('trailingVisual', { component: Icon })
    this.rendersOne('extra')

    this.actions({ select: 'yo-common--list-item:select', open: 'yo-common--list-item:open' })
    this.target('title')

    this.validates('cannotHaveBothLeadingVisualAndThumbnail', 'selectedNeedsASelectLabel', 'expandableMustBeInteractive')
  }

  /**
   * A row shows an icon or a cover before its title, not both.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static cannotHaveBothLeadingVisualAndThumbnail ({ slots }) {
    return !(slots.leadingVisual && slots.thumbnail)
  }

  /**
   * A selected row shows a ticked checkbox, which needs a name.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static selectedNeedsASelectLabel ({ selected, selectLabel }) {
    return !selected || selectLabel !== ''
  }

  /**
   * Only a title button can say whether what it opens is expanded.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static expandableMustBeInteractive ({ expandable, interactive }) {
    return !expandable || interactive
  }

  /**
   * The current row's bar and the unread square, then the row: the
   * checkbox, the leading visual or the cover, the main column (the title's
   * line, the descriptions, the extra) and the trailing visual.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const { leadingVisual, thumbnail, descriptions, trailingVisual, extra } = this.slots
    const bar = this.htmlTag('span', { aria: { hidden: true }, classes: 'tw:absolute tw:inset-y-0 tw:left-0 tw:w-1 tw:bg-ink' })
    const square = this.htmlTag('span', { aria: { hidden: true }, classes: 'tw:absolute tw:left-3 tw:top-[26px] tw:size-2 tw:bg-ink' })
    // a cover gives the row a little more room
    const row = this.htmlTag('div', { classes: thumbnail ? 'tw:flex tw:gap-4 tw:px-8 tw:py-5' : 'tw:flex tw:gap-3 tw:px-8 tw:py-4' })
    const titleLine = html`<div class="tw:flex tw:items-start tw:gap-2 tw:pb-0.5">${ListItem.titleFor(this)}${ListItem.trailingFor(this)}</div>`
    const extraLine = extra
      ? html`<div class="tw:grid tw:grid-cols-[16px_minmax(0,1fr)] tw:gap-x-2.5"><span></span><div class=${ABOVE_THE_ROW}>${extra}</div></div>`
      : nothing
    return html`
      ${this.current ? bar.render() : nothing}
      ${this.marker ? square.render() : nothing}
      ${row.render(html`
        ${ListItem.checkboxFor(this)}
        ${leadingVisual ? html`<span class=${VISUAL_HOLDER}>${leadingVisual}</span>` : nothing}
        ${thumbnail ? html`<div class="tw:w-14 tw:shrink-0">${thumbnail}</div>` : nothing}
        <div class="tw:flex-1 tw:min-w-0 tw:flex tw:flex-col tw:gap-1.5">${titleLine}${descriptions}${extraLine}</div>
        ${trailingVisual ? html`<span class=${VISUAL_HOLDER}>${trailingVisual}</span>` : nothing}`)}`
  }

  /**
   * The selection checkbox, in a holder shown while the list is selecting,
   * else on hover, else on keyboard focus inside the row: three conditions
   * that exclude each other.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} item
   * @returns {unknown}
   */
  static checkboxFor (item) {
    if (!item.selectLabel) return nothing
    const holder = item.htmlTag('span', {
      classes: `${ABOVE_THE_ROW} tw:hidden tw:mt-1 tw:group-data-[selecting=true]/list:flex ` +
        'tw:group-data-[selecting=false]/list:group-hover/item:flex ' +
        'tw:group-data-[selecting=false]/list:not-group-hover/item:group-focus-within/item:flex'
    })
    return holder.render(Checkbox.render({
      labelVisuallyHidden: true,
      values: { checked: item.selected },
      slots: { default: item.selectLabel },
      actions: { change: item.boundMethodToChildComponent('requestSelect') }
    }))
  }

  /**
   * The title, cut after two lines, with the marker's word before it for
   * screen readers; in a Tooltip with the whole title once it is cut, and
   * in a button stretched over the row when the row is interactive.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} item
   * @returns {import('lit-html').TemplateResult}
   */
  static titleFor (item) {
    const word = item.marker ? html`<span class="tw:sr-only">${item.marker} </span>` : nothing
    // The row measures the Text, its holder's first element: a target can't be set on another component's element.
    const holder = item.htmlTag('span', { classes: `tw:block tw:flex-1 tw:min-w-0 ${ABOVE_THE_ROW}`, stimulus: [item.stimulus.target('title')] })
    const text = holder.render(Text.render({
      id: `${item.id}-title`,
      size: 'large',
      weight: item.marker ? 'semibold' : 'normal',
      truncate: 'twoLines',
      slots: { default: html`${word}${item.slots.default}` }
    }))
    // In a template of its own: the plain holder and the tooltip's are built the same way, so lit would otherwise
    // reuse the holder's element for the tooltip instead of replacing it.
    const title = item.truncated
      ? html`${Tooltip.render({
        id: `${item.id}-title-tooltip`,
        values: { delay: 'medium' },
        slots: { trigger: text, default: item.slots.default }
      })}`
      : text
    if (!item.interactive) return title
    const button = item.htmlTag('button', {
      attributes: { type: 'button' },
      aria: { expanded: item.expandable ? item.expanded : null },
      classes: 'tw:flex-1 tw:min-w-0 tw:p-0 tw:bg-transparent tw:border-0 tw:text-left tw:text-ink tw:cursor-pointer ' +
        'tw:after:absolute tw:after:inset-0 tw:focus-visible:outline-none ' +
        'tw:focus-visible:after:outline-2 tw:focus-visible:after:outline-edge tw:focus-visible:after:-outline-offset-2',
      stimulus: [item.stimulus.action('click', 'requestOpen')]
    })
    return button.render(title)
  }

  /**
   * The trailing actions, always invisible and small and described by the
   * title, then the thin line and the ⋯ menu, as the caller made it.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} item
   * @returns {unknown}
   */
  static trailingFor (item) {
    const { trailingActions, trailingMenu } = item.slots
    if (trailingActions.length === 0 && !trailingMenu) return nothing
    const actions = trailingActions.map(action => action.render({ variant: 'invisible', size: 'small', aria: { describedby: `${item.id}-title` } }))
    const line = trailingActions.length > 0 && trailingMenu
      ? html`<span aria-hidden="true" class="tw:w-px tw:h-4 tw:mx-1.5 tw:bg-line"></span>`
      : nothing
    return html`
      <div class="${ABOVE_THE_ROW} tw:shrink-0 tw:flex tw:items-center tw:gap-1 tw:-mr-2 tw:-mt-0.5">
        ${actions}${line}${trailingMenu ?? nothing}
      </div>`
  }

  /** @type {ResizeObserver | undefined} tells it when its title's room changes */
  #resizes
  /** @type {number | undefined} the frame it measures its title on, after a change of room */
  #frame

  /** The select action's own method, before the caller's: nothing to add. */
  select () {}

  /** The open action's own method, before the caller's: nothing to add. */
  open () {}

  /**
   * The checkbox changed: the row reports its new state as `select`, and
   * the caller sets `selected` in return.
   *
   * @param {Event} event the Checkbox's change, from its input
   */
  requestSelect (event) {
    this.dispatch('select', { detail: { selected: event.target.checked } })
  }

  /**
   * The title button was pressed: the row reports it as `open`. A click on
   * the cut title's tooltip, whose bubble sits inside the button, opens
   * nothing.
   *
   * @param {MouseEvent} event
   */
  requestOpen (event) {
    if (!event.target.closest('[role="tooltip"]')) this.dispatch('open')
  }

  disconnect () {
    this.#resizes?.disconnect()
    this.#resizes = undefined
    window.cancelAnimationFrame(this.#frame)
  }

  // The title is measured when it is placed (again when the tooltip wraps it) and whenever its room changes. After a
  // change of room, on the next frame: wrapping it in the tooltip replaces it, which an observer can't take in while
  // it is still delivering ("ResizeObserver loop completed").
  titleTargetConnected (title) {
    this.#resizes ??= new window.ResizeObserver(() => this.#measureSoon())
    this.#resizes.observe(title)
    this.#measure()
  }

  titleTargetDisconnected (title) {
    this.#resizes?.unobserve(title)
  }

  #measureSoon () {
    window.cancelAnimationFrame(this.#frame)
    this.#frame = window.requestAnimationFrame(() => this.#measure())
  }

  #measure () {
    if (!this.hasTitleTarget) return
    const text = this.titleTarget.firstElementChild
    this.truncatedValue = text.scrollHeight > text.clientHeight
  }
}
