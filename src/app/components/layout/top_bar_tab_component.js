import { BaseComponent, html, nothing, StimulusValueTypes } from '../../../lib/ui_framework/index.js'
import { ButtonComponent } from '../../../lib/ui_framework/components/button_component.js'
import { CounterComponent } from '../../../lib/ui_framework/components/counter_component.js'
import { IconComponent } from '../../../lib/ui_framework/components/icon_component.js'

/**
 * One section in the TopBar: its icon and name, and a small Counter after the
 * name when something is waiting there (running downloads, unread notices).
 * A link to the section, or a button when the view switches sections with a press.
 * Only ever used through TopBar's `tabs` slot.
 *
 * The current section is in ink, underlined by a 4px ink line the bar's full
 * height, and marked `aria-current="page"`; the others are muted. These are
 * navigation links, not an ARIA tablist: each opens a page.
 *
 * @example
 * // through TopBar's tabs slot
 * { values: { label: 'Downloads', icon: 'list', count: 4 }, current: true, attributes: { href: '#downloads' } }
 */
export class TopBarTabComponent extends BaseComponent {
  static {
    this.defaultTag('a', { allowed: ['a', 'button'] })
    this.attribute({ type: ({ tag }) => (tag === 'button' ? 'button' : null) })
    this.aria({ current: ({ current }) => (current ? 'page' : null) })

    // Stretched to the bar's height and 1px past it, over the bar's bottom line, as the underline is
    // drawn. 4px at the top, and at the bottom the underline or 4px of padding, keep the content
    // centred: only the current tab has a border, since forced colours paint even a transparent one.
    // The 4px each side give the focus ring room off the icon and the counter, and the negative
    // margin keeps the spacing the boards draw.
    this.classes('tw:self-stretch tw:-mb-px tw:-mx-1 tw:px-1 tw:pt-1 tw:flex tw:items-center tw:gap-2 ' +
      'tw:font-ui tw:text-sm tw:font-medium tw:no-underline tw:cursor-pointer ' +
      'tw:focus-visible:outline-2 tw:focus-visible:-outline-offset-2 tw:focus-visible:outline-edge')
    this.variants('current', {
      false: 'tw:pb-1 tw:text-ink-muted tw:hover:text-ink',
      true: 'tw:border-b-4 tw:border-ink tw:text-ink'
    }, { default: false })

    this.value('label', StimulusValueTypes.String, { default: '' })
    this.value('icon', StimulusValueTypes.String, { default: '' })
    this.value('count', StimulusValueTypes.Number)

    this.actions({ press: 'click' })

    this.validates('labelMustBeGiven', 'iconMustBeGiven', 'linkMustHaveAnHref')
  }

  /**
   * The label is the tab's words and its name.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static labelMustBeGiven ({ label }) {
    return label.trim() !== ''
  }

  /**
   * Every section has its icon, so the bar reads the same as the rail.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static iconMustBeGiven ({ icon }) {
    return icon !== ''
  }

  /**
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean} Button's rule: a link goes somewhere
   */
  static linkMustHaveAnHref (renderArguments) {
    return ButtonComponent.linkMustHaveAnHref(renderArguments)
  }

  /**
   * The icon, the label and, when above 0, the count. The space keeps the
   * name "Downloads 4", not "Downloads4"; the flex row drops it from the look.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    return html`${IconComponent.render({ values: { name: this.icon } })}<span>${this.label}</span> ${this.count > 0
      ? CounterComponent.render({ variant: 'primary', size: 'small', values: { count: this.count } })
      : nothing}`
  }

  /** The press action's own method, before the caller's: a link is followed by the browser, a button does what the view says. */
  press () {}
}
