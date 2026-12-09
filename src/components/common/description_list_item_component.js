import { BaseComponent, html } from '../../lib/ui_framework/index.js'
import { TextComponent } from './text_component.js'

/** A small list's terms are 12px, a step under the 13px TextComponent. */
const SMALL_LIST_TERM = 'tw:group-data-[size=small]/dl:text-xs tw:group-data-[size=small]/dl:leading-4'

/**
 * One row of a DescriptionList: a `<div>` holding the label in a `<dt>` and
 * the value in a `<dd>`. Only ever used through DescriptionList's `items`
 * slot. The row, label and value read the list's layout, size and divided
 * look from its data attributes (the named group `group/dl`), so nothing is chosen here.
 *
 * @example
 * // through DescriptionList's items slot
 * DescriptionList.render({ slots: { items: [{ truncate: true, slots: { term: 'Source', default: 'arxiv.org/pdf/1706.03762' } }] } })
 */
export class DescriptionListItemComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    // Columns by default; stacked and divided read the list's attributes, so the two layouts never apply together.
    this.classes('tw:col-span-2 tw:grid tw:grid-cols-subgrid tw:items-baseline ' +
      'tw:group-data-[layout=stacked]/dl:col-span-1 tw:group-data-[layout=stacked]/dl:flex tw:group-data-[layout=stacked]/dl:flex-col ' +
      'tw:group-data-[layout=stacked]/dl:items-stretch tw:group-data-[layout=stacked]/dl:gap-0.5 ' +
      'tw:group-data-[divided=true]/dl:py-2.5 tw:group-data-[divided=true]/dl:border-b tw:group-data-[divided=true]/dl:border-line ' +
      'tw:group-data-[divided=true]/dl:first:border-t')
    // One line with "…": the <dd> becomes a block (flex items can't show an ellipsis) and is cut.
    this.variants('truncate', { false: '', true: 'tw:[&>dd]:block tw:[&>dd]:truncate' }, { default: false })
    this.rendersOne('term', { required: true })
    this.rendersOne('default', { required: true })
  }

  static template () {
    return html`
      <dt class="tw:flex">${TextComponent.render({ font: 'ui', size: 'mediumSmall', weight: 'semibold', tone: 'muted', classes: SMALL_LIST_TERM, slots: { default: this.slots.term.render() } })}</dt>
      <dd class="tw:m-0 tw:min-w-0 tw:flex tw:flex-wrap tw:items-baseline tw:gap-x-3 tw:gap-y-1 tw:font-content tw:text-[15px] tw:leading-5 tw:text-ink tw:[overflow-wrap:anywhere] tw:group-data-[size=small]/dl:text-sm">${this.slots.default.render()}</dd>`
  }
}
