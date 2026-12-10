import { BaseComponent, html } from '../index.js'
import { EyebrowComponent } from './eyebrow_component.js'
import { TimelineItemComponent } from './timeline_item_component.js'

/**
 * One day of a Timeline, or any span its caller groups by: an `<li>` with
 * its heading, an `<h2>` holding an Eyebrow beside a small ink square on the
 * rail, then an `<ol>` of its entries (TimelineItems), newest first. The
 * first group's rail starts at its square, so the line never sticks out
 * above the timeline.
 *
 * Entries are placed by position, as List's rows are: a typed slot doesn't
 * expose its id. Only ever used through Timeline's `groups`. Every word
 * comes from the caller, translated.
 *
 * @example
 * // in a Timeline's groups
 * { slots: { heading: 'Today', items: notices.map(entryOf) } }
 */
export class TimelineGroupComponent extends BaseComponent {
  static {
    this.defaultTag('li', { allowed: ['li'] })
    this.classes('tw:group/day')
    this.rendersOne('heading', { required: true })
    this.rendersMany('items', { component: TimelineItemComponent, required: true })
  }

  /**
   * The heading's row, on the rail like an entry's, then the entries.
   *
   * @this {import('../component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    return html`
      <h2 class="tw:relative tw:m-0 tw:grid tw:grid-cols-[20px_minmax(0,1fr)] tw:items-center tw:gap-x-2.5 tw:px-4 tw:pt-3.5 tw:pb-1.5
        tw:before:absolute tw:before:inset-y-0 tw:before:left-[25.5px] tw:before:w-px tw:before:bg-line tw:group-first/day:before:top-[22px]">
        <span aria-hidden="true" class="tw:relative tw:justify-self-center tw:size-[9px] tw:bg-ink"></span>
        ${EyebrowComponent.render({ slots: { default: this.slots.heading.render() } })}
      </h2>
      <ol class="tw:m-0 tw:p-0 tw:list-none">${this.slots.items.map(item => item.render())}</ol>`
  }
}
