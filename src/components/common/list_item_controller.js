import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import Checkbox from './checkbox_controller.js'
import Icon from './icon_controller.js'
import IconButton from './icon_button_controller.js'
import ListItemDescription from './list_item_description_controller.js'
import ListItemTitle from './list_item_title_controller.js'
import Menu from './menu_controller.js'

/** A leading or trailing visual: muted, lined up with the title's first line, or in the middle of the row. */
const VISUAL_HOLDER = 'tw:flex tw:shrink-0 tw:text-ink-muted ' +
  'tw:group-data-[visual-alignment=title]/item:mt-1 tw:group-data-[visual-alignment=center]/item:self-center'

/**
 * Above an interactive row's stretched title button: the trailing buttons and the extra stay clickable on their own,
 * and the pointer reaches the title itself, the cut title's tooltip trigger.
 */
const ABOVE_THE_ROW = 'tw:relative tw:z-10'

/** In select mode, the checkbox's label stretched over the whole row, above everything raised in it. */
const STRETCHED_OVER_THE_ROW = 'tw:after:absolute tw:after:inset-0 tw:after:z-20'

/**
 * One row of a List: the shared grammar of the Downloads, Documents,
 * Notices and Configurations lists. A leading icon or a cover; a title in
 * Literata, cut after two lines; lines of description on a 16px icon grid;
 * room under them for a progress bar or one action; small icon buttons on
 * the title's line, with a thin line before the ⋯ menu; a muted trailing
 * visual; and, while its List is `selecting` (select mode), a selection
 * checkbox.
 *
 * In select mode a row picks itself for a batch, and nothing in it acts on
 * the row alone: it shows its checkbox, whose hit area covers the whole
 * row, and drops its trailing actions, its menu, its title button and its
 * open panel. Out of select mode it shows no checkbox. Its List passes
 * `selecting` to every row.
 *
 * States: on white (`prominent`: a running download, an unread notice),
 * `selected` (sunk fill), `current` (the open row: sunk fill and an ink bar),
 * unread (`marker`: a bold title, a small ink square and a word for
 * screen readers) and `dimmed` (the title's line at 70%: a document gone
 * from the reMarkable, whose state word says so). The leading and
 * trailing visuals sit on the title's first line, or in the middle of the
 * row with `visualAlignment: 'center'`. An `interactive` row
 * opens something as a whole: its title is a button stretched over the
 * row, under the checkbox, the trailing buttons and `extra`. An
 * `expandable` row that opens in place shows its `panel` under the whole
 * row while `expanded`, and its title button points at it with
 * `aria-controls`.
 *
 * The title is a ListItemTitle: a cut title shows in full in a Tooltip on
 * hover and, in interactive rows, on keyboard focus of the title button;
 * screen readers already read it in full. Every word comes from the caller,
 * translated.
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
 * // a row that opens in place, holding a form while open
 * {
 *   id: 'site-arxiv',
 *   values: { interactive: true, expandable: true, expanded: true },
 *   slots: {
 *     default: 'arxiv.org',
 *     leadingVisual: { values: { name: 'globe' } },
 *     trailingVisual: { values: { name: 'chevron-down' } },
 *     panel: this.editorFor(site)
 *   },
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
    // the title's line dims itself behind data-dimmed; the descriptions, already muted, stay as they are to keep
    // their contrast, and so do the cover, the visuals and the checkbox
    this.variants('dimmed', { false: '', true: '' }, { default: false })
    // where the leading and trailing visuals sit, written on their holders behind data-visual-alignment: on the
    // title's first line, or in the middle of the row (Configurations, whose rows' icons stand for the whole row)
    this.variants('visualAlignment', { title: '', center: '' }, { default: 'title' })

    this.value('marker', StimulusValueTypes.String, { default: '' })
    this.value('selectLabel', StimulusValueTypes.String, { default: '' })
    // set by the List, for every row: select mode
    this.value('selecting', StimulusValueTypes.Boolean, { default: false })
    this.value('interactive', StimulusValueTypes.Boolean, { default: false })
    this.value('expandable', StimulusValueTypes.Boolean, { default: false })
    this.value('expanded', StimulusValueTypes.Boolean, { default: false })

    this.aria({ current: ({ current }) => current || null })

    this.rendersOne('default', { required: true })
    this.rendersOne('leadingVisual', { component: Icon })
    this.rendersOne('thumbnail')
    this.rendersMany('descriptions', { component: ListItemDescription })
    this.rendersMany('trailingActions', { component: IconButton })
    this.rendersOne('trailingMenu', { component: Menu })
    this.rendersOne('trailingVisual', { component: Icon })
    this.rendersOne('extra')
    this.rendersOne('panel')

    this.actions({ select: 'yo-common--list-item:select', open: 'yo-common--list-item:open' })

    this.validates(
      'cannotHaveBothLeadingVisualAndThumbnail', 'selectedNeedsASelectLabel', 'selectingNeedsASelectLabel',
      'expandableMustBeInteractive', 'panelNeedsAnExpandableRow'
    )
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
   * In select mode every row shows its checkbox, which needs a name.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static selectingNeedsASelectLabel ({ selecting, selectLabel }) {
    return !selecting || selectLabel !== ''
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
   * Only a row that opens in place has something to show under it.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static panelNeedsAnExpandableRow ({ expandable, slots }) {
    return !slots.panel || expandable
  }

  /**
   * The current row's bar and the unread square, then the row: the
   * checkbox, the leading visual or the cover, the main column (the title's
   * line, the descriptions, the extra) and the trailing visual; then, while
   * open, the panel across the whole row.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const { leadingVisual, thumbnail, descriptions, trailingVisual, extra, panel } = this.slots
    const bar = this.htmlTag('span', { aria: { hidden: true }, classes: 'tw:absolute tw:inset-y-0 tw:left-0 tw:w-1 tw:bg-ink' })
    const square = this.htmlTag('span', { aria: { hidden: true }, classes: 'tw:absolute tw:left-3 tw:top-[26px] tw:size-2 tw:bg-ink' })
    // a cover gives the row a little more room; the row holds the title button's stretch, so the panel stays out of it
    const row = this.htmlTag('div', { classes: thumbnail ? 'tw:relative tw:flex tw:gap-4 tw:px-8 tw:py-5' : 'tw:relative tw:flex tw:gap-3 tw:px-8 tw:py-4' })
    const titleLine = html`<div class="tw:flex tw:items-start tw:gap-2 tw:pb-0.5 tw:group-data-[dimmed=true]/item:opacity-70">${ListItem.titleFor(this)}${ListItem.trailingFor(this)}</div>`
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
        ${trailingVisual ? html`<span class=${VISUAL_HOLDER}>${trailingVisual}</span>` : nothing}`)}
      ${ListItem.showsPanel(this) ? html`<div id="${this.id}-panel" class="tw:px-8 tw:pt-2 tw:pb-7">${panel}</div>` : nothing}`
  }

  /**
   * The selection checkbox, in select mode only. Its label stretches over
   * the row, above the title and the extra, so a click anywhere on the row
   * ticks it; the holder is not positioned, so the row is what the stretch
   * fills.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} item
   * @returns {unknown}
   */
  static checkboxFor (item) {
    if (!item.selecting) return nothing
    const holder = item.htmlTag('span', { classes: 'tw:flex tw:mt-1' })
    return holder.render(Checkbox.render({
      labelVisuallyHidden: true,
      classes: STRETCHED_OVER_THE_ROW,
      values: { checked: item.selected },
      slots: { default: item.selectLabel },
      actions: { change: item.boundMethodToChildComponent('requestSelect') }
    }))
  }

  /**
   * The title, in Literata, cut after two lines, bold with a marker; in a
   * button stretched over the row when the row is interactive, except in
   * select mode, where the checkbox covers the row instead.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} item
   * @returns {import('lit-html').TemplateResult}
   */
  static titleFor (item) {
    const title = ListItemTitle.render({
      id: `${item.id}-title`,
      size: 'large',
      weight: item.marker ? 'semibold' : 'normal',
      classes: `tw:flex-1 ${ABOVE_THE_ROW}`,
      values: { marker: item.marker },
      slots: { default: item.slots.default }
    })
    if (!item.interactive || item.selecting) return title
    const button = item.htmlTag('button', {
      attributes: { type: 'button' },
      aria: {
        expanded: item.expandable ? item.expanded : null,
        controls: ListItem.showsPanel(item) ? `${item.id}-panel` : null
      },
      classes: 'tw:flex-1 tw:min-w-0 tw:p-0 tw:bg-transparent tw:border-0 tw:text-left tw:text-ink tw:cursor-pointer ' +
        'tw:after:absolute tw:after:inset-0 tw:focus-visible:outline-none ' +
        'tw:focus-visible:after:outline-2 tw:focus-visible:after:outline-edge tw:focus-visible:after:-outline-offset-2',
      stimulus: [item.stimulus.action('click', 'requestOpen')]
    })
    return button.render(title)
  }

  /**
   * Whether the row shows its panel: it has one, it is open, and the list
   * is not in select mode.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} item
   * @returns {boolean}
   */
  static showsPanel (item) {
    return Boolean(item.slots.panel) && item.expanded && !item.selecting
  }

  /**
   * The trailing actions, always invisible and small and described by the
   * title, then the thin line and the ⋯ menu, as the caller made it; none in
   * select mode, where nothing acts on one row.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} item
   * @returns {unknown}
   */
  static trailingFor (item) {
    const { trailingActions, trailingMenu } = item.slots
    if (item.selecting || (trailingActions.length === 0 && !trailingMenu)) return nothing
    const actions = trailingActions.map(action => action.render({ variant: 'invisible', size: 'small', aria: { describedby: `${item.id}-title` } }))
    const line = trailingActions.length > 0 && trailingMenu
      ? html`<span aria-hidden="true" class="tw:w-px tw:h-4 tw:mx-1.5 tw:bg-line"></span>`
      : nothing
    return html`
      <div class="${ABOVE_THE_ROW} tw:shrink-0 tw:flex tw:items-center tw:gap-1 tw:-mr-2 tw:-mt-0.5">
        ${actions}${line}${trailingMenu ?? nothing}
      </div>`
  }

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
}
