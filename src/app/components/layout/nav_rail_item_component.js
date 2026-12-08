import { BaseComponent, html, nothing, StimulusValueTypes } from '../../../lib/ui_framework/index.js'
import { ButtonComponent } from '../../../lib/ui_framework/components/button_component.js'
import { CounterComponent } from '../../../lib/ui_framework/components/counter_component.js'
import { IconComponent } from '../../../lib/ui_framework/components/icon_component.js'
import { TooltipComponent } from '../../../lib/ui_framework/components/tooltip_component.js'

/**
 * One section of the NavRail, a square the rail's width: its 20px icon, named
 * by a Tooltip to the right, and, when something waits there, a small
 * Counter on the icon's top right corner. A link to the section (the caller
 * gives its `href`), or a button when the view switches sections with a
 * press. Only ever used through NavRail's `items` slot.
 *
 * Its name is the tooltip's words followed by the counter's ("Downloads
 * 4"), so the count is said with the section. The current section is filled,
 * marked with a 4px ink bar on its left, and `aria-current="page"`.
 *
 * @example
 * // through NavRail's items slot
 * { values: { label: 'Downloads', icon: 'list', count: 4 }, current: true, attributes: { href: '#downloads' } }
 */
export class NavRailItemComponent extends BaseComponent {
  static {
    this.defaultTag('a', { allowed: ['a', 'button'] })
    this.attribute({ type: ({ tag }) => (tag === 'button' ? 'button' : null) })

    this.classes('tw:relative tw:shrink-0 tw:flex tw:items-center tw:justify-center tw:w-full tw:h-14 tw:p-0 ' +
      'tw:border-0 tw:font-ui tw:no-underline tw:cursor-pointer ' +
      'tw:focus-visible:outline-2 tw:focus-visible:-outline-offset-2 tw:focus-visible:outline-edge')
    // the bar is a border, not a fill, so forced colours keep it
    this.variants('current', {
      false: 'tw:bg-transparent tw:text-ink-muted tw:hover:not-active:bg-sunk tw:hover:text-ink tw:active:bg-track',
      true: 'tw:bg-sunk tw:text-ink ' +
        'tw:before:absolute tw:before:inset-y-0 tw:before:left-0 tw:before:border-l-4 tw:before:border-ink'
    }, { default: false })

    this.value('label', StimulusValueTypes.String, { default: '' })
    this.value('icon', StimulusValueTypes.String, { default: '' })
    this.value('count', StimulusValueTypes.Number)

    this.aria({
      current: ({ current }) => (current ? 'page' : null),
      labelledby: ({ id, count }) => (count > 0 ? `${id}-tooltip-bubble ${id}-counter` : `${id}-tooltip-bubble`)
    })
    this.actions({ press: 'click' })

    this.validates('labelMustBeGiven', 'iconMustBeGiven', 'linkMustHaveAnHref')
  }

  /**
   * The label is the item's only name, and its tooltip.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static labelMustBeGiven ({ label }) {
    return label.trim() !== ''
  }

  /**
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static iconMustBeGiven ({ icon }) {
    return icon !== ''
  }

  /**
   * A link with nowhere to go can't take focus, and its tooltip has nothing to open on: Button's rule.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static linkMustHaveAnHref (renderArguments) {
    return ButtonComponent.linkMustHaveAnHref(renderArguments)
  }

  /**
   * The icon, the counter when something waits, and the tooltip.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    return html`
      ${IconComponent.render({ size: 'large', values: { name: this.icon } })}
      ${this.count > 0
        ? CounterComponent.render({
          id: `${this.id}-counter`,
          size: 'small',
          variant: 'primary',
          // on the icon's top right corner, high enough that even 99+, growing left, leaves most of the icon in view
          classes: 'tw:absolute tw:top-1.5 tw:right-1',
          values: { count: this.count }
        })
        : nothing}
      ${TooltipComponent.render({
        id: `${this.id}-tooltip`,
        values: { type: 'label', direction: 'e' },
        slots: { default: this.label }
      })}`
  }

  /**
   * The press action's own method, before the caller's: the tooltip sits
   * inside the item, and a click on it neither follows the link nor counts
   * as a press.
   *
   * @param {MouseEvent} event
   */
  press (event) {
    if (event.target.closest('[role="tooltip"]')) {
      event.preventDefault()
      event.stopImmediatePropagation()
    }
  }
}
