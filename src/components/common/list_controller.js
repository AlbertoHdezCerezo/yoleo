import { BaseComponent, html, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { ListItemController } from './list_item_controller.js'
import { SkeletonController } from './skeleton_controller.js'

/** The loading rows' widths, as on Dp10: the title's, then its two lines'. */
const PLACEHOLDERS = [
  ['60%', '70%', '45%'],
  ['45%', '60%', '50%'],
  ['70%', '55%', '40%'],
  ['50%', '65%', '45%']
]

/**
 * A plain list of rows (ListItems), each with its own controls: not a
 * listbox, since its rows hold buttons and checkboxes. While `selecting`
 * (select mode) it passes that to every row, which shows its checkbox and
 * drops its own buttons, so the view never sets it row by row. It shows
 * four skeleton rows while it is `busy` with no rows yet. Rows sit on the
 * page colour with a line under each one, and no frame around the list.
 *
 * Rows are placed by position: rendering the list again updates them in
 * place, so a row keeps its element and the focus inside it, but a row's own
 * state (its checkbox, its cut title, a shortened path) follows its
 * position, not its item.
 *
 * With no rows and not busy, it renders nothing: the view shows a
 * Blankslate instead.
 *
 * @example
 * List.render({
 *   aria: { label: 'Downloads' },
 *   selecting: this.selecting,
 *   values: { busy: this.loading },
 *   slots: { items: downloads.map(download => ({ slots: { default: download.title } })) }
 * })
 */
export class ListController extends BaseComponent {
  static {
    this.defaultTag('ul', { allowed: ['ul'] })
    this.classes('tw:m-0 tw:p-0 tw:list-none tw:flex tw:flex-col')
    // yes/no: select mode, passed to every row
    this.variants('selecting', { false: '', true: '' }, { default: false })
    this.value('busy', StimulusValueTypes.Boolean, { default: false })
    this.aria({ busy: ({ busy }) => busy || null })
    // ListItem options without `selecting`: the list adds it
    this.rendersMany('items', { component: ListItemController, completedInTemplate: true })
  }

  /**
   * The rows, by position, each told whether the list is selecting; the
   * loading rows while busy with none.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    if (this.busy && this.slots.items.length === 0) return html`${PLACEHOLDERS.map(skeletonRow)}`
    return html`${this.slots.items.map(item => item.render({ values: { selecting: this.selecting } }))}`
  }
}

/**
 * One loading row: a title and two lines, hidden from screen readers (the
 * list is `aria-busy`, and the view announces the wait once).
 *
 * @param {string[]} widths the title's, then the lines'
 * @returns {import('lit-html').TemplateResult}
 */
function skeletonRow ([title, ...lines]) {
  return html`
    <li aria-hidden="true" class="tw:px-8 tw:py-4 tw:flex tw:flex-col tw:gap-2.5 tw:border-b tw:border-line">
      ${SkeletonController.render({ variant: 'title', values: { width: title } })}
      ${lines.map(width => SkeletonController.render({ variant: 'text', values: { width } }))}
    </li>`
}
