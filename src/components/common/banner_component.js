import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { ButtonComponent } from './button_component.js'
import { IconButtonComponent } from './icon_button_component.js'
import { IconComponent } from './icon_component.js'
import { TextComponent } from './text_component.js'

/**
 * A notice across the top of a view: an icon, a heading, an optional
 * description, an optional action and an optional dismiss button. The
 * variant gives it its fill and its icon shape, so colour is never alone.
 * Boxed inside content by default; `flush` for the strip under a view's
 * header. Every word comes from the caller.
 *
 * It is a `<section>` named by its heading (an `h2` unless `headingTag`
 * says otherwise), so screen reader users find it by landmark or heading.
 * A banner that appears because of what the user just did sets `announce`:
 * danger becomes an alert, the others a status. One that is there when the
 * view opens is read in page order.
 *
 * The banner never hides itself: its dismiss button fires `dismiss`, with
 * `detail.hadFocus` when the button had focus, and the view stops rendering
 * it and moves focus on.
 *
 * @example
 * // the strip under the Downloads header (Dp16)
 * Banner.render({
 *   variant: 'attention',
 *   flush: true,
 *   slots: {
 *     heading: '2 downloads were interrupted when the browser closed',
 *     leadingVisual: { values: { name: 'pulse' } },
 *     primaryAction: {
 *       slots: { default: 'Restart both', leadingVisual: { values: { name: 'retry' } } },
 *       actions: { press: this.boundMethodToChildComponent('restartInterrupted') }
 *     }
 *   }
 * })
 *
 * @example
 * // a notice the user may put away
 * Banner.render({
 *   variant: 'attention',
 *   values: { dismissLabel: 'Dismiss' },
 *   slots: { heading: '4 documents are nearing 50 days', description: 'Review them before they reach 50 days.' },
 *   actions: { dismiss: this.boundMethodToChildComponent('hideAgeBanner') }
 * })
 */
export class BannerComponent extends BaseComponent {
  static {
    this.defaultTag('section', { allowed: ['section'] })
    this.classes('tw:flex tw:items-start tw:gap-3 tw:py-4 tw:text-ink tw:font-ui tw:border')
    // The icon's colour is a rule about a child: on the Icon right inside the banner. The default one inherits the ink.
    this.variants('variant', {
      default: 'tw:bg-surface tw:border-edge',
      success: 'tw:bg-success-tint tw:border-success tw:*:data-[component=common--icon]:text-success',
      attention: 'tw:bg-attention-tint tw:border-attention tw:*:data-[component=common--icon]:text-attention',
      danger: 'tw:bg-danger-tint tw:border-danger tw:*:data-[component=common--icon]:text-danger'
    }, { default: 'default' })
    // Behind its own data attribute, so it wins over the base's plain border.
    this.variants('flush', {
      false: 'tw:px-4',
      true: 'tw:px-8 tw:data-[flush=true]:border-t-0 tw:data-[flush=true]:border-x-0'
    }, { default: false })
    this.value('announce', StimulusValueTypes.Boolean)
    this.value('headingTag', StimulusValueTypes.String, { default: 'h2', in: ['h2', 'h3', 'h4', 'h5', 'h6'] })
    this.value('dismissLabel', StimulusValueTypes.String, { default: '' })
    this.rendersOne('heading', { required: true })
    this.rendersOne('description')
    this.rendersOne('leadingVisual', { component: IconComponent })
    this.rendersOne('primaryAction', { component: ButtonComponent })
    this.attribute({ role: ({ announce, variant }) => (announce ? (variant === 'danger' ? 'alert' : 'status') : null) })
    // The heading's id is built from the element's id: the caller's or the generated one.
    this.aria({ labelledby: ({ id }) => `${id}-heading` })
    this.actions({ dismiss: 'yo-common--banner:dismiss' })

    this.validates('dangerWithAnActionCannotBeDismissed')
  }

  /**
   * A danger banner with the action that fixes it stays until the problem
   * is fixed: it can't be put away.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static dangerWithAnActionCannotBeDismissed ({ variant, dismissLabel, slots }) {
    return !(variant === 'danger' && slots.primaryAction.hasContent && dismissLabel)
  }

  /**
   * The variant's icon, or the caller's, 2px lower to sit on the heading's
   * first line; the heading, description and action in a column that wraps;
   * and the dismiss button last.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const icon = { default: 'info', success: 'check', attention: 'alert', danger: 'no-access' }[this.variant]
    // also merged into the caller's leadingVisual
    const iconOptions = { classes: 'tw:mt-0.5' }
    // a flex heading, so the Text's line alone sets its height; the Text takes the banner's colour
    const heading = this.htmlTag(this.headingTag, { id: `${this.id}-heading`, classes: 'tw:flex tw:m-0' })
    const headingText = TextComponent.render({ font: 'ui', weight: 'semibold', classes: { 'tw:text-ink': false }, slots: { default: this.slots.heading.render() } })
    const actions = this.htmlTag('div', { classes: 'tw:flex tw:flex-wrap tw:items-center tw:gap-3 tw:mt-3' })
    return html`
      ${this.slots.leadingVisual.hasContent ? this.slots.leadingVisual.render(iconOptions) : IconComponent.render({ values: { name: icon }, ...iconOptions })}
      <div class="tw:flex-1 tw:min-w-0">
        ${heading.render(headingText)}
        ${this.slots.description.hasContent ? TextComponent.render({ tag: 'p', font: 'ui', tone: 'muted', slots: { default: this.slots.description.render() } }) : nothing}
        ${this.slots.primaryAction.hasContent ? actions.render(this.slots.primaryAction.render({ size: 'small' })) : nothing}
      </div>
      ${this.dismissLabel
        ? IconButtonComponent.render({
          variant: 'invisible',
          size: 'small',
          values: { label: this.dismissLabel },
          slots: { icon: { values: { name: 'x' } } },
          actions: { press: this.boundMethodToChildComponent('requestDismiss') }
        })
        : nothing}`
  }

  /**
   * The dismiss button's press: fires the banner's own `dismiss` event,
   * telling the view whether focus was inside the banner (on the button),
   * so it can move it on before it stops rendering the banner.
   */
  requestDismiss () {
    this.dispatch('dismiss', { detail: { hadFocus: this.element.contains(document.activeElement) } })
  }

  /** The dismiss action's own method, before the caller's: nothing to do, the view removes the banner. */
  dismiss () {}
}
