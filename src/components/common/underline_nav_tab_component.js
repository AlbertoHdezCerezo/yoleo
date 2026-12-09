import { BaseComponent, html } from '../../lib/ui_framework/index.js'
import { CounterComponent } from './counter_component.js'

/**
 * One tab of an UnderlineNav: a `<button role="tab">` with its label and,
 * optionally, a Counter after it (a count of 0 shows). Only ever used
 * through UnderlineNav's `tabs` slot, which gives it its id, its panel
 * (`aria-controls`) and whether it is selected.
 *
 * The selected tab draws a 2px ink underline over the nav's line, in ink and
 * semibold; the others are muted. Only the selected tab is a Tab stop: the
 * arrow keys move between them (see UnderlineNav).
 *
 * @example
 * // through UnderlineNav's tabs slot
 * UnderlineNav.render({
 *   values: { label: 'Download' },
 *   slots: {
 *     tabs: [{ slots: { default: 'Attempts', counter: { values: { count: 3 } } } }],
 *     panels: [{ slots: { default: attemptCards } }]
 *   }
 * })
 */
export class UnderlineNavTabComponent extends BaseComponent {
  static {
    this.defaultTag('button', { allowed: ['button'] })
    this.attribute({
      type: 'button',
      role: 'tab',
      // one Tab stop for the tab list: the selected tab
      tabindex: ({ selected }) => (selected ? 0 : -1)
    })
    this.aria({ selected: ({ selected }) => selected })
    // The negative margin lays the underline over the tab list's 1px line.
    this.classes('tw:inline-flex tw:items-center tw:gap-1.5 tw:h-10 tw:px-0.5 tw:-mb-px ' +
      'tw:border-0 tw:border-b-2 tw:bg-transparent tw:font-ui tw:text-[13px] tw:cursor-pointer ' +
      'tw:focus-visible:outline-2 tw:focus-visible:-outline-offset-2 tw:focus-visible:outline-edge')
    // yes/no, set by UnderlineNav only: the selected tab's underline and weight
    this.variants('selected', {
      false: 'tw:border-transparent tw:text-ink-muted tw:hover:text-ink tw:hover:border-line',
      true: 'tw:border-ink tw:text-ink tw:font-semibold'
    }, { default: false })
    this.rendersOne('default', { required: true })
    this.rendersOne('counter', { component: CounterComponent })
  }

  static template () {
    // The space keeps the name "Attempts 3", not "Attempts3"; the flex row drops it from the look.
    return html`<span>${this.slots.default.render()}</span> ${this.slots.counter.render()}`
  }
}
