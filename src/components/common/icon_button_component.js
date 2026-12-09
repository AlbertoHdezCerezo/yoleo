import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import {
  ButtonComponent,
  BUTTON_CLASSES, BUTTON_INACTIVE, BUTTON_LOADING, BUTTON_SIZES, BUTTON_VARIANTS, stopUnavailablePress, TOOLTIP_CURSOR
} from './button_component.js'
import { IconComponent } from './icon_component.js'
import { SpinnerComponent } from './spinner_component.js'
import { TooltipComponent, TOOLTIP_DIRECTIONS } from './tooltip_component.js'

/**
 * A square button with one icon and no visible text, in every variant and
 * size of Button, and an extra small one, 24px, for a token's remove
 * button. Its `label` is required: it names the button for screen readers
 * and shows in a tooltip on hover and keyboard focus. With a
 * `tooltip` slot, the tooltip shows that description instead and the label
 * stays the name.
 *
 * It shares Button's look, states and presses, but not its class: Button's
 * label slot is required, and a subclass can't drop it. Button's options
 * that need text (a label, other visuals, a count, alignment, block) are
 * not declared, so passing one raises an ArgumentError.
 *
 * @example
 * IconButton.render({
 *   variant: 'invisible', size: 'small',
 *   values: { label: 'Pause' },
 *   slots: { icon: { values: { name: 'pause' } } },
 *   actions: { press: this.boundMethodToChildComponent('pause') }
 * })
 * IconButton.render({
 *   variant: 'invisible', size: 'small',
 *   values: { label: 'Try again' },
 *   slots: { icon: { values: { name: 'retry' } }, tooltip: 'Starts a new attempt from the beginning' }
 * })
 */
export class IconButtonComponent extends BaseComponent {
  static {
    this.defaultTag('button', { allowed: ['button', 'a'] })
    this.attribute({ type: ({ tag }) => (tag === 'button' ? 'button' : null) })

    this.classes(BUTTON_CLASSES)
    // Button centres its content through alignContent, which needs text; the icon is always centred.
    this.classes('tw:justify-center')
    this.variants('variant', BUTTON_VARIANTS, { default: 'default' })
    // Square at every size: behind its own data attribute, so it wins over Button's plain padding.
    this.variants('size', {
      // the 24px target size, for a remove button inside a small token
      xsmall: 'tw:h-6 tw:min-w-6 tw:text-xs tw:data-[size=xsmall]:w-6 tw:data-[size=xsmall]:px-0 ' +
        'tw:not-data-[variant=invisible]:not-data-[inactive=true]:shadow-hard-sm ' +
        'tw:not-data-[variant=invisible]:not-data-[inactive=true]:active:shadow-hard-press-sm',
      small: `${BUTTON_SIZES.small} tw:data-[size=small]:w-7.5 tw:data-[size=small]:px-0`,
      medium: `${BUTTON_SIZES.medium} tw:data-[size=medium]:w-9.5 tw:data-[size=medium]:px-0`,
      large: `${BUTTON_SIZES.large} tw:data-[size=large]:w-11 tw:data-[size=large]:px-0`
    }, { default: 'medium' })
    this.variants('loading', BUTTON_LOADING, { default: false })
    this.variants('inactive', BUTTON_INACTIVE, { default: false })

    this.value('label', StimulusValueTypes.String, { default: '' })
    this.value('tooltipDirection', StimulusValueTypes.String, { default: 's', in: TOOLTIP_DIRECTIONS })
    this.value('loadingAnnouncement', StimulusValueTypes.String, { default: '' })

    this.rendersOne('icon', { component: IconComponent, required: true })
    this.rendersOne('tooltip', { component: TooltipComponent })

    // The name is the label tooltip's bubble; with a `tooltip` slot, the label, and that tooltip describes it.
    this.aria({
      disabled: ({ inactive, loading }) => (inactive || loading) || null,
      labelledby: ({ id, slots }) => (slots.tooltip.hasContent ? null : `${id}-tooltip-bubble`),
      label: ({ label, slots }) => (slots.tooltip.hasContent ? label : null),
      describedby: ({ id, slots }) => (slots.tooltip.hasContent ? `${id}-tooltip-bubble` : null)
    })
    this.actions({ press: 'click' })

    this.validates('labelMustBeGiven', 'linkMustHaveAnHref', 'linkCannotBeInactiveOrLoading', 'inactiveCannotBeLoading')
  }

  /**
   * An icon alone is not a name.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static labelMustBeGiven ({ label }) {
    return label !== ''
  }

  /**
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean} Button's rule
   */
  static linkMustHaveAnHref (renderArguments) {
    return ButtonComponent.linkMustHaveAnHref(renderArguments)
  }

  /**
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean} Button's rule
   */
  static linkCannotBeInactiveOrLoading (renderArguments) {
    return ButtonComponent.linkCannotBeInactiveOrLoading(renderArguments)
  }

  /**
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean} Button's rule
   */
  static inactiveCannotBeLoading (renderArguments) {
    return ButtonComponent.inactiveCannotBeLoading(renderArguments)
  }

  // The live region is always there, empty at rest, so screen readers announce the words when loading starts.
  static template () {
    return html`
      ${this.loading ? SpinnerComponent.render() : this.slots.icon.render()}
      <span class="tw:sr-only" aria-live="polite">${this.loading ? this.loadingAnnouncement : nothing}</span>
      ${IconButtonComponent.tooltipFor(this)}`
  }

  /**
   * The label tooltip, or the caller's description tooltip, opening in the
   * tooltip direction. Its id is the one the ARIA points at.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {import('lit-html').TemplateResult}
   */
  static tooltipFor ({ id, label, tooltipDirection, slots }) {
    const options = { id: `${id}-tooltip`, classes: TOOLTIP_CURSOR }
    return slots.tooltip.hasContent
      ? slots.tooltip.render({ ...options, values: { type: 'description', direction: tooltipDirection } })
      : TooltipComponent.render({ ...options, values: { type: 'label', direction: tooltipDirection }, slots: { default: label } })
  }

  /**
   * The press action's own method, before the caller's: Button's, which
   * stops presses while inactive or loading, and clicks on the tooltip.
   *
   * @param {MouseEvent} event
   */
  press (event) {
    stopUnavailablePress(this, event)
  }
}
