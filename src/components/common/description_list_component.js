import { BaseComponent, html } from '../../lib/ui_framework/index.js'
import { DescriptionListItemComponent } from './description_list_item_component.js'

/**
 * Label and value pairs in a `<dl>`, one row per item: the label in the
 * interface font, muted; the value in the content font. Screen readers
 * announce each term with its value, with no extra ARIA. Columns line the
 * labels up in a column as wide as the longest one, up to 40% of the list;
 * stacked puts each label above its value, for places under about 320px.
 * Dates, numbers and sizes in the values are formatted by the caller.
 *
 * @example
 * // a download's details (Dp20)
 * DescriptionList.render({
 *   size: 'small',
 *   slots: {
 *     items: [
 *       { slots: { term: 'Name', default: download.name } },
 *       { truncate: true, slots: { term: 'Source', default: download.source } }
 *     ]
 *   }
 * })
 */
export class DescriptionListComponent extends BaseComponent {
  static {
    this.defaultTag('dl', { allowed: ['dl'] })
    this.classes('tw:group/dl tw:m-0 tw:grid tw:gap-x-4')
    // The row gap: the size's, unless stacked (behind not-data-[divided=true]) or divided (rows carry their own padding).
    this.variants('layout', {
      columns: 'tw:grid-cols-[fit-content(40%)_minmax(0,1fr)]',
      stacked: 'tw:grid-cols-[minmax(0,1fr)] tw:not-data-[divided=true]:gap-y-3'
    }, { default: 'columns' })
    this.variants('size', { medium: 'tw:gap-y-1.5', small: 'tw:gap-y-1' }, { default: 'medium' })
    this.variants('divided', { false: '', true: 'tw:data-[divided=true]:gap-y-0' }, { default: false })
    this.rendersMany('items', { component: DescriptionListItemComponent, required: true })
  }

  static template () {
    return html`${this.slots.items.map(slot => slot.render())}`
  }
}
