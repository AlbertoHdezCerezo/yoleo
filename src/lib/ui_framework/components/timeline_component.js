import { BaseComponent, html, StimulusValueTypes } from '../index.js'
import { SkeletonComponent } from './skeleton_component.js'
import { TimelineGroupComponent } from './timeline_group_component.js'

/** The loading entries' widths: the time's, the title's, then the description's. */
const PLACEHOLDERS = [
  ['32px', '70%', '85%'],
  ['32px', '55%', '65%'],
  ['32px', '65%', '75%'],
  ['32px', '45%', '60%']
]

/**
 * What happened, in order: the events of a section such as Notices, newest
 * first, on a 1px rail, grouped by day (TimelineGroups), each entry with its
 * time above its title and its kind's icon on the rail (TimelineItems). It
 * reads as one history rather than a list of items, and its type is small
 * (13px titles, 12px descriptions, 11px times), so more fits on a panel.
 *
 * It is an `<ol>` of the groups, each holding an `<ol>` of its entries, so
 * screen readers hear how many days and how many entries in each, and can
 * jump between the days' headings. It shows four skeleton entries while it
 * is `busy` with no groups yet; with none and not busy, it renders nothing,
 * and the view shows a Blankslate instead.
 *
 * Groups are placed by position, as List's rows are: rendering it again
 * updates them in place, so an entry keeps its element and the focus inside
 * it, but follows its position, not its item.
 *
 * @example
 * Timeline.render({
 *   aria: { label: 'Notices' },
 *   values: { busy: this.loading },
 *   slots: {
 *     groups: [
 *       { slots: { heading: 'Today', items: [{ id: 'notice-7', tone: 'danger', values: { datetime: '2026-12-09T09:32' }, slots: { time: '09:32', icon: { values: { name: 'x' } }, default: 'Couldn’t send “Board minutes”' } }] } }
 *     ]
 *   }
 * })
 */
export class TimelineComponent extends BaseComponent {
  static {
    this.defaultTag('ol', { allowed: ['ol'] })
    this.classes('tw:m-0 tw:p-0 tw:pb-3 tw:list-none')
    this.value('busy', StimulusValueTypes.Boolean, { default: false })
    this.aria({ busy: ({ busy }) => busy || null })
    this.rendersMany('groups', { component: TimelineGroupComponent })
  }

  /**
   * The groups, by position; the loading entries while busy with none.
   *
   * @this {import('../component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    if (this.busy && this.slots.groups.length === 0) return html`${PLACEHOLDERS.map(skeletonEntry)}`
    return html`${this.slots.groups.map(group => group.render())}`
  }
}

/**
 * One loading entry: a time, a title and a line, beside an empty square on
 * the rail, hidden from screen readers (the timeline is `aria-busy`, and the
 * view announces the wait once).
 *
 * @param {string[]} widths the time's, the title's, then the line's
 * @returns {import('lit-html').TemplateResult}
 */
function skeletonEntry ([time, title, line]) {
  return html`
    <li aria-hidden="true" class="tw:relative tw:grid tw:grid-cols-[20px_minmax(0,1fr)] tw:gap-x-2.5 tw:gap-y-1.5 tw:px-4 tw:py-2.5
      tw:before:absolute tw:before:inset-y-0 tw:before:left-[25.5px] tw:before:w-px tw:before:bg-line">
      <span class="tw:col-start-2">${SkeletonComponent.render({ variant: 'text', values: { width: time } })}</span>
      <span class="tw:relative tw:col-start-1 tw:size-5 tw:box-border tw:border tw:border-line tw:bg-surface"></span>
      <span class="tw:flex tw:flex-col tw:gap-1.5">
        ${SkeletonComponent.render({ variant: 'title', values: { width: title } })}
        ${SkeletonComponent.render({ variant: 'text', values: { width: line } })}
      </span>
    </li>`
}
